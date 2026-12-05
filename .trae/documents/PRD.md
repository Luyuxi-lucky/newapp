## 1. Product Overview
一款注重安全的全网可用通讯聊天程序，支持账号注册登录、好友添加、实时聊天及内置小游戏功能，仅用于个人编程学习。

## 2. Core Features

### 2.1 User Roles
| Role | Registration Method | Core Permissions |
|------|---------------------|------------------|
| User | Nickname + Password | Register, Login, Add Friends, Chat, Play Game |

### 2.2 Feature Module
1. **Login/Register Page**: Account registration with nickname and password, login functionality
2. **Main Chat Interface**: Friends list sidebar, chat windows, friend invitation system
3. **Mini Game**: Horizontal scrolling game with coin collection and enemy defense

### 2.3 Page Details
| Page Name | Module Name | Feature description |
|-----------|-------------|---------------------|
| Login/Register | Registration | Fill custom nickname, enter password twice to complete registration |
| Login/Register | Login | Enter nickname and password to authenticate |
| Main Interface | Friends List | Left sidebar displaying all added friends |
| Main Interface | Friend Invitation | Top-left corner button to generate IP address and invite code |
| Main Interface | Chat Window | Independent dialog window for each friend, supports text and emojis |
| Main Interface | Mini Game | Top-right corner button to launch horizontal scrolling game |

## 3. Core Process

### User Registration & Login
```mermaid
flowchart TD
    A[Open App] --> B{Logged In?}
    B -->|No| C[Show Register/Login]
    C --> D{Register or Login?}
    D -->|Register| E[Enter Nickname]
    E --> F[Enter Password]
    F --> G[Confirm Password]
    G --> H[Submit Registration]
    H --> I[Save User Data]
    I --> J[Auto Login]
    D -->|Login| K[Enter Nickname]
    K --> L[Enter Password]
    L --> M[Verify Credentials]
    M -->|Valid| J
    M -->|Invalid| N[Show Error]
    B -->|Yes| O[Show Main Interface]
```

### Friend Addition
```mermaid
flowchart TD
    A[Click Invite Button] --> B[Generate IP + Invite Code]
    B --> C[Send to Target User]
    D[Target User Receives Info] --> E[Enter IP + Invite Code]
    E --> F[Submit Friend Request]
    F --> G[Sender Receives Request]
    G --> H{Accept Request?}
    H -->|Yes| I[Establish Friendship]
    H -->|No| J[Reject Request]
```

### Chat Process
```mermaid
flowchart TD
    A[Select Friend from List] --> B[Open Chat Window]
    B --> C[Enter Message Text]
    C --> D[Select Emoji Optional]
    D --> E[Send Message]
    E --> F[Save to Database]
    F --> G[Real-time Update]
```

### Mini Game
```mermaid
flowchart TD
    A[Click Game Button] --> B[Start Game]
    B --> C[Player Controls Character]
    C --> D{Collect Coin?}
    D -->|Yes| E[+10 Points]
    D -->|No| F{Enemy Encounter?}
    F -->|Yes| G{Defend with Stone?}
    G -->|Yes| H[+5 Points]
    G -->|No| I{Hit by Enemy?}
    I -->|Yes| J[-1 Life]
    I -->|No| K[Continue]
    J --> L{Game Over?}
    L -->|Yes| M[Show Score]
    L -->|No| K
    F -->|No| K
    E --> K
```

## 4. User Interface Design

### 4.1 Design Style
- **Primary Color**: Deep indigo (#4338CA) - represents trust and security
- **Secondary Color**: Emerald green (#10B981) - for success states
- **Accent Color**: Amber (#F59E0B) - for interactive elements
- **Button Style**: Rounded corners (12px), subtle shadows, hover scale effects
- **Font**: 'JetBrains Mono' for tech feel, 'Inter' for readability
- **Layout**: Modern sidebar layout with floating chat windows
- **Icon Style**: Lucide React icons, clean and minimalist

### 4.2 Page Design Overview
| Page Name | Module Name | UI Elements |
|-----------|-------------|-------------|
| Login/Register | Form | Centered card layout, gradient background, input fields with icons |
| Main Interface | Sidebar | Dark theme, friend avatars with status indicators, scrollable list |
| Main Interface | Invitation Modal | Modal with IP and invite code display, copy buttons |
| Main Interface | Chat Window | Message bubbles, emoji picker, input area |
| Main Interface | Game | Canvas-based game, score display, life indicators |

### 4.3 Responsiveness
- Desktop-first design
- Mobile adaptation: collapsible sidebar, stacked layout
- Touch optimization for game controls on mobile

## 5. Security Considerations
- Passwords stored with bcrypt hashing
- JWT tokens for authentication
- Input validation on all forms
- Secure WebSocket connections for real-time chat
- Rate limiting on API endpoints