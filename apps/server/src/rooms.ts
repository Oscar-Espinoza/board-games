import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { GameDefinition } from '@board-games/game-core';
import type {
  ActionRequest,
  Credentials,
  RoomView,
  ReplyErrorCode,
} from '@board-games/game-core';

type Seat = {
  id: string;
  name: string;
  token: string;
  bot?: boolean;
  socketId: string | null;
  reservedUntil: number | null;
  accepted: Set<string>;
};
type Room = {
  id: string;
  definition: GameDefinition;
  seats: Seat[];
  hostId: string;
  state: unknown;
  options: unknown;
  practice: boolean;
  botAt: number;
  round: number;
  revision: number;
  touched: number;
};
export class RoomError extends Error {
  constructor(
    message: string,
    readonly code?: ReplyErrorCode,
  ) {
    super(message);
    this.name = 'RoomError';
  }
}
/** Pause between bot moves (and before the first) so practice plays stay readable. */
const BOT_DELAY = 900;
/** Bots never disconnect; a person is present while a socket holds the seat. */
const present = (seat: Seat) => !!seat.bot || seat.socketId !== null;
const fail = (message: string, code?: ReplyErrorCode): never => {
  throw new RoomError(message, code);
};
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    fail('Invalid request');
  return (value as string).trim();
}
function matches(a: string, b: unknown) {
  return (
    a.length > 0 &&
    typeof b === 'string' &&
    Buffer.byteLength(b) === Buffer.byteLength(a) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
/** In-memory authority. Tokens and canonical state never appear in a room projection. */
export class Rooms {
  readonly rooms = new Map<string, Room>();
  // O(1) socket-to-room lookup for bind checks and disconnects.
  private readonly socketRoom = new Map<string, Room>();
  // Server-wide, so fresh sockets cannot bypass the per-socket limiter.
  private created: number[] = [];
  constructor(
    readonly games: Map<string, GameDefinition>,
    readonly graceMs = 120_000,
    readonly now = Date.now,
    readonly random = Math.random,
  ) {}
  private room(id: unknown) {
    return this.rooms.get(text(id, 64)) ?? fail('Room not found');
  }
  private seat(room: Room, socketId: string) {
    return (
      room.seats.find((s) => s.socketId === socketId) ??
      fail('Join the room first')
    );
  }
  private ensureUnbound(socketId: string) {
    if (this.socketRoom.has(socketId)) fail('Already in a room');
  }
  private newSeat(name: unknown, socketId: string): Seat {
    return {
      id: randomUUID(),
      name: text(name, 32),
      token: randomBytes(32).toString('hex'),
      socketId,
      reservedUntil: null,
      accepted: new Set(),
    };
  }
  private credentials(room: Room, seat: Seat): Credentials {
    return { roomId: room.id, playerId: seat.id, token: seat.token };
  }
  create(
    socketId: string,
    request: { gameId?: unknown; name?: unknown; options?: unknown },
  ): Credentials {
    this.ensureUnbound(socketId);
    if (this.rooms.size >= 64) fail('Too many rooms');
    this.created = this.created.filter((at) => this.now() - at < 60_000);
    if (this.created.length >= 12)
      fail('Too many new rooms; try again in a minute');
    const definition =
      this.games.get(text(request.gameId, 32)) ?? fail('Unknown game');
    const practice = !!(
      request.options &&
      typeof request.options === 'object' &&
      'practice' in request.options &&
      request.options.practice === true
    );
    if (practice && !definition.botAction)
      fail('Practice is not available for this game');
    const seat = this.newSeat(request.name, socketId);
    const room: Room = {
      id: randomBytes(9).toString('base64url'),
      definition,
      seats: [seat],
      hostId: seat.id,
      state: null,
      options: request.options,
      practice,
      botAt: this.now() + BOT_DELAY,
      round: 0,
      revision: 0,
      touched: this.now(),
    };
    if (practice) {
      for (const name of ['Luna', 'Mateo', 'Sol'].slice(
        0,
        definition.maxPlayers - 1,
      )) {
        room.seats.push({
          id: randomUUID(),
          name,
          token: '',
          socketId: null,
          reservedUntil: null,
          accepted: new Set(),
          bot: true,
        });
      }
      room.state = definition.create(
        room.seats.map((s) => s.id),
        this.random,
        room.options,
      );
      room.round = 1;
      room.revision = 1;
    }
    this.rooms.set(room.id, room);
    this.socketRoom.set(socketId, room);
    this.created.push(this.now());
    return this.credentials(room, seat);
  }
  join(
    socketId: string,
    request: { roomId?: unknown; name?: unknown; token?: unknown },
  ): { credentials: Credentials; replacedSocket: string | null } {
    this.ensureUnbound(socketId);
    const room = this.room(request.roomId);
    this.expire(room);
    // Invalid/expired credentials are explicit errors: never silently claim another seat.
    if (request.token !== undefined) {
      const seat =
        room.seats.find((s) => matches(s.token, request.token)) ??
        fail('Reconnect token expired or invalid');
      const replacedSocket = seat.socketId;
      const host = room.hostId;
      if (replacedSocket) this.socketRoom.delete(replacedSocket);
      seat.socketId = socketId;
      this.socketRoom.set(socketId, room);
      seat.reservedUntil = null;
      room.touched = this.now();
      this.syncPresence(room);
      this.promoteHost(room);
      if (!replacedSocket || room.hostId !== host) room.revision++;
      return { credentials: this.credentials(room, seat), replacedSocket };
    }
    if (room.practice) fail('Practice rooms are private');
    const vacant = room.seats.find(
      (s) => s.socketId === null && s.reservedUntil === null,
    );
    if (!vacant && room.state !== null) fail('No available seat');
    if (!vacant && room.seats.length >= room.definition.maxPlayers)
      fail('Room is full');
    const incoming = this.newSeat(request.name, socketId);
    // Active-game replacement keeps the game seat ID, but rotates the secret and display name.
    const seat = vacant ?? incoming;
    if (vacant)
      Object.assign(vacant, {
        name: incoming.name,
        token: incoming.token,
        socketId,
        reservedUntil: null,
        accepted: new Set(),
      });
    else room.seats.push(seat);
    this.socketRoom.set(socketId, room);
    this.syncPresence(room, vacant?.id);
    this.promoteHost(room);
    room.revision++;
    room.touched = this.now();
    return { credentials: this.credentials(room, seat), replacedSocket: null };
  }
  start(roomId: string, socketId: string) {
    const room = this.room(roomId);
    const seat = this.seat(room, socketId);
    if (seat.id !== room.hostId) fail('Only the room host can start');
    if (room.state !== null && !room.definition.isFinished(room.state))
      fail('Game already started');
    if (!room.seats.every(present)) fail('Wait for every seat to connect');
    if (room.seats.length < room.definition.minPlayers)
      fail('Not enough players');
    room.state = room.definition.create(
      room.seats.map((s) => s.id),
      this.random,
      room.options,
    );
    room.botAt = this.now() + BOT_DELAY;
    room.round++;
    room.revision++;
    room.touched = this.now();
    for (const s of room.seats) s.accepted.clear();
  }
  action(roomId: string, socketId: string, request: ActionRequest) {
    const room = this.room(roomId);
    const seat = this.seat(room, socketId);
    const id = text(request.id, 64);
    if (request.round !== room.round)
      fail('Round changed; try again', 'MATCH_CHANGED');
    if (seat.accepted.has(id)) return false;
    if (request.revision !== room.revision)
      fail('Table updated; try again', 'STALE_REVISION');
    if (room.state === null) fail('Game has not started');
    room.state = room.definition.apply(
      room.state,
      seat.id,
      request.action,
      this.random,
      { hostId: room.hostId },
    );
    room.revision++;
    room.botAt = this.now() + BOT_DELAY;
    room.touched = this.now();
    seat.accepted.add(id);
    if (seat.accepted.size > 256)
      seat.accepted.delete(seat.accepted.keys().next().value!);
    return true;
  }
  synchronize(
    roomId: string,
    socketId: string,
    request: { id?: unknown; round?: unknown },
  ) {
    const room = this.room(roomId);
    const seat = this.seat(room, socketId);
    return {
      room: this.view(roomId, socketId),
      accepted:
        request.round === room.round &&
        typeof request.id === 'string' &&
        seat.accepted.has(request.id),
    };
  }
  disconnect(socketId: string): string | null {
    const room = this.socketRoom.get(socketId);
    if (!room) return null;
    this.socketRoom.delete(socketId);
    const seat = room.seats.find((s) => s.socketId === socketId);
    if (!seat) return null;
    seat.socketId = null;
    seat.reservedUntil = this.now() + this.graceMs;
    this.syncPresence(room);
    room.revision++;
    room.touched = this.now();
    this.promoteHost(room);
    return room.id;
  }
  private syncPresence(room: Room, replacedPlayer?: string) {
    if (room.state !== null && room.definition.presence)
      room.state = room.definition.presence(
        room.state,
        room.seats.filter(present).map((s) => s.id),
        replacedPlayer,
      );
  }
  private promoteHost(room: Room) {
    if (!room.seats.some((s) => s.id === room.hostId && s.socketId))
      room.hostId = room.seats.find((s) => s.socketId)?.id ?? room.hostId;
  }
  private expire(room: Room) {
    let changed = false;
    for (const seat of room.seats) {
      if (
        seat.socketId === null &&
        seat.reservedUntil !== null &&
        seat.reservedUntil <= this.now()
      ) {
        seat.token = '';
        seat.reservedUntil = null;
        seat.accepted.clear();
        changed = true;
      }
    }
    if (room.state === null)
      room.seats = room.seats.filter(
        (s) => s.socketId !== null || s.reservedUntil !== null,
      );
    if (changed) {
      room.revision++;
      this.promoteHost(room);
    }
    return changed;
  }
  /** At most one accepted bot intention per room/tick so plays stay readable. */
  advanceBots(): string[] {
    const changed: string[] = [];
    for (const room of this.rooms.values()) {
      if (
        !room.practice ||
        !room.definition.botAction ||
        room.state === null ||
        room.definition.isFinished(room.state) ||
        this.now() < room.botAt ||
        !room.seats.some((s) => !s.bot && s.socketId)
      )
        continue;
      for (const seat of room.seats.filter((s) => s.bot)) {
        const action = room.definition.botAction(
          room.definition.view(room.state, seat.id),
        );
        if (action === null) continue;
        room.state = room.definition.apply(
          room.state,
          seat.id,
          action,
          this.random,
          { hostId: room.hostId },
        );
        room.revision++;
        room.touched = this.now();
        room.botAt = this.now() + BOT_DELAY;
        changed.push(room.id);
        break;
      }
    }
    return changed;
  }
  sweep(): string[] {
    const changed: string[] = [];
    for (const room of this.rooms.values()) {
      if (this.expire(room)) changed.push(room.id);
      // Lobbies go once expire() leaves no seats; abandoned games after an
      // hour, even when browser tabs stay open elsewhere.
      if (
        (room.state === null && !room.seats.length) ||
        (!room.seats.some((s) => s.socketId) &&
          this.now() - room.touched > Math.max(this.graceMs, 3_600_000))
      )
        this.rooms.delete(room.id);
    }
    return changed;
  }
  sockets(roomId: string) {
    return (
      this.rooms
        .get(roomId)
        ?.seats.flatMap((s) => (s.socketId ? [s.socketId] : [])) ?? []
    );
  }
  /** Builds every connected seat's projection for a room, sharing public room metadata. */
  views(roomId: string): [string, RoomView][] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    const players = room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      connected: present(s),
      ...(s.bot ? { bot: true } : {}),
      reservedUntil: s.reservedUntil,
    }));
    const status: RoomView['status'] =
      room.state === null
        ? 'lobby'
        : room.definition.isFinished(room.state)
          ? 'finished'
          : 'playing';
    const out: [string, RoomView][] = [];
    for (const seat of room.seats) {
      if (!seat.socketId) continue;
      out.push([
        seat.socketId,
        {
          id: room.id,
          gameId: room.definition.id,
          practice: room.practice,
          hostId: room.hostId,
          playerId: seat.id,
          players,
          status,
          revision: room.revision,
          round: room.round,
          game:
            room.state === null
              ? null
              : room.definition.view(room.state, seat.id),
        },
      ]);
    }
    return out;
  }
  view(roomId: string, socketId: string): RoomView {
    const room = this.room(roomId);
    const seat = this.seat(room, socketId);
    return {
      id: room.id,
      gameId: room.definition.id,
      practice: room.practice,
      hostId: room.hostId,
      playerId: seat.id,
      players: room.seats.map((s) => ({
        id: s.id,
        name: s.name,
        connected: present(s),
        ...(s.bot ? { bot: true } : {}),
        reservedUntil: s.reservedUntil,
      })),
      status:
        room.state === null
          ? 'lobby'
          : room.definition.isFinished(room.state)
            ? 'finished'
            : 'playing',
      revision: room.revision,
      round: room.round,
      game:
        room.state === null ? null : room.definition.view(room.state, seat.id),
    };
  }
}
