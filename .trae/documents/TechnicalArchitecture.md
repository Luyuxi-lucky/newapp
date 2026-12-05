## 1. Architecture Design
```mermaid
flowchart TD
    A[Client Browser] -->|HTTP/WebSocket| B[Express Backend]
    B --> C[(SQLite Database)]
    B --> D[Node.js WebSocket Server]
```

## 2. Technology Description
- **Frontend**: React@18 + TypeScript + TailwindCSS@3 + Vite
- **Backend**: Express@4 + TypeScript
- **Database**: SQLite (with better-sqlite3)
- **Real-time Communication**: Socket.IO
- **State Management**: Zustand
- **Icons**: Lucide React

## 3. Route Definitions

| Route | Purpose |
|-------|---------|
| / | Login/Register page |
| /chat | Main chat interface |
| /game | Game page (optional, can be modal) |

## 4. API Definitions

### 4.1 Authentication Routes

#### POST /api/auth/register
**Request:**
```typescript
{
  nickname: string;
  password: string;
  confirmPassword: string;
}
```

**Response:**
```typescript
{
  success: boolean;
  message: string;
  token?: string;
  user?: { id: string; nickname: string };
}
```

#### POST /api/auth/login
**Request:**
```typescript
{
  nickname: string;
  password: string;
}
```

**Response:**
```typescript
{
  success: boolean;
  message: string;
  token?: string;
  user?: { id: string; nickname: string };
}
```

### 4.2 Friend Routes

#### POST /api/friends/generate-invite
**Request:**
```typescript
{
  userId: string;
}
```

**Response:**
```typescript
{
  success: boolean;
  inviteCode: string;
  ipAddress: string;
}
```

#### POST /api/friends/request
**Request:**
```typescript
{
  requesterId: string;
  targetIp: string;
  inviteCode: string;
}
```

**Response:**
```typescript
{
  success: boolean;
  message: string;
}
```

#### GET /api/friends/:userId
**Response:**
```typescript
{
  success: boolean;
  friends: Array<{
    id: string;
    nickname: string;
    createdAt: string;
  }>;
}
```

#### POST /api/friends/accept
**Request:**
```typescript
{
  userId: string;
  requesterId: string;
}
```

**Response:**
```typescript
{
  success: boolean;
  message: string;
}
```

### 4.3 Message Routes

#### GET /api/messages/:userId/:friendId
**Response:**
```typescript
{
  success: boolean;
  messages: Array<{
    id: string;
    senderId: string;
    content: string;
    createdAt: string;
  }>;
}
```

### 4.4 Game Routes

#### POST /api/game/save-score
**Request:**
```typescript
{
  userId: string;
  score: number;
}
```

**Response:**
```typescript
{
  success: boolean;
}
```

#### GET /api/game/high-score/:userId
**Response:**
```typescript
{
  success: boolean;
  highScore: number;
}
```

## 5. Server Architecture Diagram
```mermaid
flowchart TD
    A[HTTP Requests] --> B[Controllers]
    B --> C[Services]
    C --> D[Database]
    E[WebSocket Connections] --> F[Socket Handler]
    F --> C
```

## 6. Data Model

### 6.1 Data Model Definition
```mermaid
erDiagram
    USERS {
        string id PK
        string nickname UK
        string password_hash
        datetime created_at
    }
    
    FRIEND_REQUESTS {
        string id PK
        string requester_id FK
        string target_id FK
        string invite_code
        enum status pending/accepted/rejected
        datetime created_at
    }
    
    FRIENDSHIPS {
        string id PK
        string user1_id FK
        string user2_id FK
        datetime created_at
    }
    
    MESSAGES {
        string id PK
        string sender_id FK
        string receiver_id FK
        string content
        datetime created_at
    }
    
    GAME_SCORES {
        string id PK
        string user_id FK
        integer score
        datetime created_at
    }
    
    USERS ||--o{ FRIEND_REQUESTS : "sends"
    USERS ||--o{ FRIEND_REQUESTS : "receives"
    USERS ||--o{ FRIENDSHIPS : "has"
    USERS ||--o{ MESSAGES : "sends"
    USERS ||--o{ MESSAGES : "receives"
    USERS ||--o{ GAME_SCORES : "has"
```

### 6.2 Data Definition Language

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  nickname TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE friend_requests (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  invite_code TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (requester_id) REFERENCES users(id),
  FOREIGN KEY (target_id) REFERENCES users(id)
);

CREATE TABLE friendships (
  id TEXT PRIMARY KEY,
  user1_id TEXT NOT NULL,
  user2_id TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user1_id) REFERENCES users(id),
  FOREIGN KEY (user2_id) REFERENCES users(id),
  UNIQUE(user1_id, user2_id)
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  FOREIGN KEY (receiver_id) REFERENCES users(id)
);

CREATE TABLE game_scores (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
```

## 7. WebSocket Events

| Event | Description | Payload |
|-------|-------------|---------|
| connection | Client connects | { userId } |
| disconnect | Client disconnects | { userId } |
| send-message | Send message to friend | { senderId, receiverId, content } |
| new-message | Receive message | { message } |
| friend-request | New friend request | { request } |
| friend-request-accepted | Request accepted | { friendship } |