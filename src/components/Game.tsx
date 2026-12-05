import { useEffect, useRef, useState, useCallback } from 'react'
import { X, Play, RotateCcw, Trophy } from 'lucide-react'
import useAuthStore from '../store/auth'

interface GameProps {
  isOpen: boolean
  onClose: () => void
}

interface GameObject {
  x: number
  y: number
  width: number
  height: number
}

interface Player extends GameObject {
  dy: number
  isJumping: boolean
}

interface Enemy extends GameObject {
  dx: number
}

interface Coin extends GameObject {
  collected: boolean
}

interface Bullet extends GameObject {
  dx: number
}

interface Stone extends GameObject {
  dx: number
}

const GAME_WIDTH = 800
const GAME_HEIGHT = 400
const GROUND_HEIGHT = 60
const GRAVITY = 0.8
const JUMP_FORCE = -15

export default function Game({ isOpen, onClose }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'gameover'>('idle')
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(3)
  const [highScore, setHighScore] = useState(0)
  
  const user = useAuthStore((state) => state.user)
  
  const playerRef = useRef<Player>({
    x: 50,
    y: GAME_HEIGHT - GROUND_HEIGHT - 50,
    width: 40,
    height: 50,
    dy: 0,
    isJumping: false
  })
  
  const enemiesRef = useRef<Enemy[]>([])
  const coinsRef = useRef<Coin[]>([])
  const bulletsRef = useRef<Bullet[]>([])
  const stonesRef = useRef<Stone[]>([])
  const keysRef = useRef<Set<string>>(new Set())
  const animationRef = useRef<number>(0)
  const lastEnemySpawnRef = useRef<number>(0)
  const lastCoinSpawnRef = useRef<number>(0)
  const gameSpeedRef = useRef<number>(3)

  const fetchWithAuth = async (url: string, options?: RequestInit) => {
    const token = localStorage.getItem('token')
    return fetch(url, {
      ...options,
      headers: {
        ...options?.headers,
        Authorization: `Bearer ${token}`
      }
    })
  }

  useEffect(() => {
    if (user) {
      fetchWithAuth(`/api/game/high-score/${user.id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setHighScore(data.highScore)
          }
        })
    }
  }, [user])

  const resetGame = useCallback(() => {
    playerRef.current = {
      x: 50,
      y: GAME_HEIGHT - GROUND_HEIGHT - 50,
      width: 40,
      height: 50,
      dy: 0,
      isJumping: false
    }
    enemiesRef.current = []
    coinsRef.current = []
    bulletsRef.current = []
    stonesRef.current = []
    keysRef.current = new Set()
    lastEnemySpawnRef.current = 0
    lastCoinSpawnRef.current = 0
    gameSpeedRef.current = 3
    setScore(0)
    setLives(3)
    setGameState('playing')
  }, [])

  const saveScore = useCallback(async () => {
    if (user && score > highScore) {
      await fetchWithAuth('/api/game/save-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, score })
      })
      setHighScore(score)
    }
  }, [user, score, highScore])

  useEffect(() => {
    if (!isOpen || gameState !== 'playing') return

    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const gameLoop = (timestamp: number) => {
      const player = playerRef.current

      if (keysRef.current.has('ArrowUp') || keysRef.current.has(' ') || keysRef.current.has('w')) {
        if (!player.isJumping) {
          player.dy = JUMP_FORCE
          player.isJumping = true
        }
      }

      player.dy += GRAVITY
      player.y += player.dy

      if (player.y >= GAME_HEIGHT - GROUND_HEIGHT - player.height) {
        player.y = GAME_HEIGHT - GROUND_HEIGHT - player.height
        player.dy = 0
        player.isJumping = false
      }

      if (timestamp - lastEnemySpawnRef.current > 1500) {
        enemiesRef.current.push({
          x: GAME_WIDTH,
          y: GAME_HEIGHT - GROUND_HEIGHT - 30,
          width: 30,
          height: 30,
          dx: -gameSpeedRef.current - 2
        })
        lastEnemySpawnRef.current = timestamp
      }

      if (timestamp - lastCoinSpawnRef.current > 1000) {
        coinsRef.current.push({
          x: GAME_WIDTH,
          y: GAME_HEIGHT - GROUND_HEIGHT - 80 - Math.random() * 100,
          width: 20,
          height: 20,
          collected: false
        })
        lastCoinSpawnRef.current = timestamp
      }

      enemiesRef.current = enemiesRef.current.filter(enemy => {
        enemy.x += enemy.dx
        
        if (
          player.x < enemy.x + enemy.width &&
          player.x + player.width > enemy.x &&
          player.y < enemy.y + enemy.height &&
          player.y + player.height > enemy.y
        ) {
          setLives(prev => {
            const newLives = prev - 1
            if (newLives <= 0) {
              setGameState('gameover')
              saveScore()
            }
            return newLives
          })
          return false
        }
        
        return enemy.x > -enemy.width
      })

      coinsRef.current = coinsRef.current.filter(coin => {
        coin.x -= gameSpeedRef.current
        
        if (!coin.collected &&
          player.x < coin.x + coin.width &&
          player.x + player.width > coin.x &&
          player.y < coin.y + coin.height &&
          player.y + player.height > coin.y
        ) {
          coin.collected = true
          setScore(prev => prev + 10)
          return false
        }
        
        return coin.x > -coin.width
      })

      bulletsRef.current = bulletsRef.current.filter(bullet => {
        bullet.x += bullet.dx
        
        for (let i = enemiesRef.current.length - 1; i >= 0; i--) {
          const enemy = enemiesRef.current[i]
          if (
            bullet.x < enemy.x + enemy.width &&
            bullet.x + bullet.width > enemy.x &&
            bullet.y < enemy.y + enemy.height &&
            bullet.y + bullet.height > enemy.y
          ) {
            enemiesRef.current.splice(i, 1)
            return false
          }
        }
        
        return bullet.x < GAME_WIDTH
      })

      stonesRef.current = stonesRef.current.filter(stone => {
        stone.x += stone.dx
        
        for (let i = enemiesRef.current.length - 1; i >= 0; i--) {
          const enemy = enemiesRef.current[i]
          if (
            stone.x < enemy.x + enemy.width &&
            stone.x + stone.width > enemy.x &&
            stone.y < enemy.y + enemy.height &&
            stone.y + stone.height > enemy.y
          ) {
            enemiesRef.current.splice(i, 1)
            setScore(prev => prev + 5)
            return false
          }
        }
        
        return stone.x < GAME_WIDTH
      })

      ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT)

      ctx.fillStyle = '#1a1a2e'
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)

      ctx.fillStyle = '#4ade80'
      ctx.fillRect(0, GAME_HEIGHT - GROUND_HEIGHT, GAME_WIDTH, GROUND_HEIGHT)

      ctx.fillStyle = '#fbbf24'
      ctx.fillRect(0, GAME_HEIGHT - GROUND_HEIGHT, GAME_WIDTH, 5)

      enemiesRef.current.forEach(enemy => {
        ctx.fillStyle = '#ef4444'
        ctx.beginPath()
        ctx.arc(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, enemy.width / 2, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(enemy.x + enemy.width / 3, enemy.y + enemy.height / 3, 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(enemy.x + enemy.width * 2 / 3, enemy.y + enemy.height / 3, 5, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.fillStyle = '#000'
        ctx.beginPath()
        ctx.arc(enemy.x + enemy.width * 0.35, enemy.y + enemy.height * 0.35, 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(enemy.x + enemy.width * 0.65, enemy.y + enemy.height * 0.35, 2, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.fillStyle = '#991b1b'
        ctx.beginPath()
        ctx.moveTo(enemy.x + enemy.width / 2, enemy.y + enemy.height * 0.6)
        ctx.lineTo(enemy.x + enemy.width * 0.3, enemy.y + enemy.height * 0.8)
        ctx.lineTo(enemy.x + enemy.width * 0.7, enemy.y + enemy.height * 0.8)
        ctx.fill()
      })

      coinsRef.current.forEach(coin => {
        ctx.fillStyle = '#fbbf24'
        ctx.beginPath()
        ctx.arc(coin.x + coin.width / 2, coin.y + coin.height / 2, coin.width / 2, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.fillStyle = '#f59e0b'
        ctx.font = 'bold 12px Arial'
        ctx.textAlign = 'center'
        ctx.fillText('$', coin.x + coin.width / 2, coin.y + coin.height / 2 + 4)
      })

      bulletsRef.current.forEach(bullet => {
        ctx.fillStyle = '#60a5fa'
        ctx.beginPath()
        ctx.arc(bullet.x + bullet.width / 2, bullet.y + bullet.height / 2, bullet.width / 2, 0, Math.PI * 2)
        ctx.fill()
      })

      stonesRef.current.forEach(stone => {
        ctx.fillStyle = '#78716c'
        ctx.beginPath()
        ctx.arc(stone.x + stone.width / 2, stone.y + stone.height / 2, stone.width / 2, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.fillStyle = '#a8a29e'
        ctx.beginPath()
        ctx.arc(stone.x + stone.width * 0.4, stone.y + stone.height * 0.4, stone.width * 0.15, 0, Math.PI * 2)
        ctx.fill()
      })

      ctx.fillStyle = '#60a5fa'
      ctx.fillRect(player.x, player.y, player.width, player.height)
      
      ctx.fillStyle = '#93c5fd'
      ctx.fillRect(player.x + 5, player.y + 5, 30, 15)
      
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(player.x + 12, player.y + 12, 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(player.x + 28, player.y + 12, 3, 0, Math.PI * 2)
      ctx.fill()
      
      ctx.fillStyle = '#f472b6'
      ctx.beginPath()
      ctx.arc(player.x + 20, player.y + 18, 4, 0, Math.PI * 2)
      ctx.fill()

      animationRef.current = requestAnimationFrame(gameLoop)
    }

    animationRef.current = requestAnimationFrame(gameLoop)

    return () => {
      cancelAnimationFrame(animationRef.current)
    }
  }, [isOpen, gameState, saveScore])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key)
      
      if (gameState === 'playing') {
        if (e.key === 'ArrowRight' || e.key === 'd') {
          bulletsRef.current.push({
            x: playerRef.current.x + playerRef.current.width,
            y: playerRef.current.y + playerRef.current.height / 2 - 5,
            width: 10,
            height: 10,
            dx: 10
          })
        }
        
        if (e.key === 'e') {
          stonesRef.current.push({
            x: playerRef.current.x + playerRef.current.width,
            y: playerRef.current.y + playerRef.current.height / 2 - 10,
            width: 20,
            height: 20,
            dx: 6
          })
        }
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [gameState])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-accent" />
            金币大冒险
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="flex items-center justify-between mb-4 px-2">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">分数</span>
              <span className="text-xl font-bold text-primary">{score}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">生命</span>
              <div className="flex gap-1">
                {[...Array(3)].map((_, i) => (
                  <span key={i} className={`text-2xl ${i < lives ? '' : 'opacity-30'}`}>
                    ❤️
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">最高分</span>
            <span className="text-lg font-semibold text-accent">{highScore}</span>
          </div>
        </div>

        <div className="relative">
          <canvas
            ref={canvasRef}
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            className="rounded-xl border-2 border-gray-200"
          />
          
          {gameState === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 rounded-xl">
              <p className="text-white text-lg mb-4">使用 ↑ 或空格跳跃</p>
              <p className="text-white text-lg mb-4">→ 或 D 发射子弹</p>
              <p className="text-white text-lg mb-6">E 投掷石块</p>
              <button
                onClick={resetGame}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-xl hover:opacity-90 transition-all"
              >
                <Play className="w-5 h-5" />
                开始游戏
              </button>
            </div>
          )}
          
          {gameState === 'gameover' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 rounded-xl">
              <p className="text-white text-2xl font-bold mb-2">游戏结束</p>
              <p className="text-white text-lg mb-4">最终分数: {score}</p>
              {score >= highScore && score > 0 && (
                <p className="text-accent text-lg font-semibold mb-4">🎉 新纪录！</p>
              )}
              <button
                onClick={resetGame}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white font-semibold rounded-xl hover:opacity-90 transition-all"
              >
                <RotateCcw className="w-5 h-5" />
                再来一局
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-4 text-sm text-gray-500">
          <span>⬆️ 跳跃</span>
          <span>→ 子弹</span>
          <span>E 石块</span>
        </div>
      </div>
    </div>
  )
}