import { OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameService, Role } from './game.service';
export declare class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
    private readonly gameService;
    server: Server;
    constructor(gameService: GameService);
    handleConnection(client: Socket): void;
    handleDisconnect(client: Socket): void;
    handleJoinLobby(playerName: string, client: Socket): void;
    handleStartGame(client: Socket): void;
    handleAction(data: {
        role: Role;
        targetId: string;
    }): void;
    handleVote(targetId: string, client: Socket): void;
}
