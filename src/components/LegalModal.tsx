import { X } from 'lucide-react'

type LegalType = 'terms' | 'privacy'

interface Props {
  type: LegalType
  onClose: () => void
}

// 法律文本集中放在这里维护，内容与当前实际实现对齐：
// 不写超出真实能力的承诺（例如不宣称某种具体加密算法细节以外没有的东西）。
export default function LegalModal({ type, onClose }: Props) {
  const isTerms = type === 'terms'

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-800">
            {isTerms ? '用户服务协议' : '隐私政策'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 text-sm text-gray-600 leading-relaxed space-y-3">
          {isTerms ? <TermsContent /> : <PrivacyContent />}
        </div>

        <div className="px-5 py-3 border-t border-gray-100">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-gradient-to-r from-primary to-primary/80 text-white text-sm font-semibold rounded-xl hover:opacity-90 transition-all"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  )
}

function TermsContent() {
  return (
    <>
      <p className="text-xs text-gray-400">更新日期：2026年12月5日</p>

      <p>欢迎使用本应用。在使用前，请仔细阅读本协议。当你勾选同意并完成注册或登录，即视为你已阅读并接受本协议全部内容。</p>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">一、服务内容</h3>
        <p>本应用向你提供即时聊天、智能云盘文件存储、AI 对话助手、方块大冒险游戏等功能。部分功能（如云盘空间大小、每日上传次数）对普通用户和 VIP 用户有不同配额，以页面显示为准。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">二、账号与安全</h3>
        <p>你需妥善保管自己的账号和密码，因账号泄露造成的损失由你自行承担。如发现账号被盗用，请立即联系管理员处理。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">三、用户行为规范</h3>
        <p>你承诺不利用本服务从事任何违法违规活动，不上传、传播违法或侵犯他人权益的内容，不干扰服务的正常运行。如有违反，管理员有权限制或终止你的账号使用。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">四、内容与存储</h3>
        <p>你上传至云盘的文件、发送的聊天消息、游戏存档等数据由你自行负责。云盘文件在服务端以加密方式存储，但你仍应对重要数据自行备份。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">五、VIP 与会员</h3>
        <p>VIP 资格由管理员在后台设置，到期后自动恢复为普通用户配额。VIP 不构成对服务可用性、数据不丢失的承诺。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">六、服务变更与终止</h3>
        <p>我们可能根据需要调整、暂停或终止部分服务，并会尽量提前通知。你也可以随时联系管理员注销账号。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">七、免责声明</h3>
        <p>因不可抗力、网络故障、服务器维护等导致的服务中断或数据丢失，我们不承担责任，法律另有规定的除外。</p>
      </section>
    </>
  )
}

function PrivacyContent() {
  return (
    <>
      <p className="text-xs text-gray-400">更新日期：2026年12月5日</p>

      <p>我们重视你的隐私。本政策说明我们收集哪些信息、如何存储与使用，以及你享有的权利。</p>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">一、我们收集的信息</h3>
        <ul className="list-disc pl-5 space-y-1">
          <li>账号信息：你注册时填写的昵称、密码（密码以加密哈希形式存储，我们不保存明文密码）。</li>
          <li>聊天数据：你与好友的聊天消息、好友关系、好友邀请码。</li>
          <li>云盘数据：你上传的文件及文件夹信息。文件内容在服务端以 AES-256-GCM 加密后存储。</li>
          <li>账号状态：积分、会员到期时间、每日上传次数统计。</li>
          <li>游戏数据：方块大冒险的云端存档与世界聊天记录。</li>
          <li>日志信息：管理员后台的登录与操作日志，用于安全审计。</li>
        </ul>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">二、信息的存储</h3>
        <p>上述信息存储在我们自己的服务器数据库及磁盘中。服务端部署到公网后，数据在传输过程中通过 HTTPS 加密。我们采取访问控制等行业通用措施保护数据安全，但无法保证绝对安全。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">三、信息的使用</h3>
        <p>收集的信息仅用于提供和改进聊天、云盘、AI、游戏等服务，以及进行安全审计，不会用于向你推送无关广告。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">四、信息的共享</h3>
        <p>我们不会向任何第三方出售或共享你的个人信息，法律法规另有要求的除外。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">五、管理员的权限</h3>
        <p>管理员通过独立密码登录后台，可查看用户列表（昵称、注册时间、积分、会员状态、当日上传次数），设置或取消 VIP、调整积分，并可备份与恢复服务器数据。管理员不会主动读取你的聊天消息内容。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">六、你的权利</h3>
        <p>你有权要求查询、更正或删除你的个人信息及注销账号。如需操作，请联系管理员。</p>
      </section>

      <section>
        <h3 className="font-semibold text-gray-800 mb-1">七、未成年人保护</h3>
        <p>若你是未成年人，请在监护人指导下使用本服务并阅读本政策。</p>
      </section>
    </>
  )
}
