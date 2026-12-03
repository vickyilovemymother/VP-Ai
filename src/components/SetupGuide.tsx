import React from 'react';
import { motion } from 'motion/react';
import { 
  Terminal, 
  Cpu, 
  Globe, 
  Settings, 
  CheckCircle2, 
  AlertTriangle,
  ArrowLeft,
  Copy,
  ExternalLink,
  Sparkles
} from 'lucide-react';

const Button = ({ children, onClick, disabled, variant = 'primary', className = '' }: any) => {
  const variants = {
    primary: 'ai-button-primary',
    secondary: 'ai-button-secondary',
    ghost: 'hover:bg-neutral-100 text-neutral-600 hover:text-neutral-900'
  };
  
  return (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`font-display transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant as keyof typeof variants]} ${className}`}
    >
      {children}
    </button>
  );
};

interface SetupGuideProps {
  onBack: () => void;
}

const CodeBlock = ({ code, language = 'powershell' }: { code: string, language?: string }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group mt-2 mb-4">
      <div className="absolute -top-3 left-4 px-2.5 py-0.5 bg-neutral-900 text-white rounded text-[10px] font-mono font-bold uppercase tracking-widest z-10 shadow-xs">
        {language}
      </div>
      <pre className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 font-mono text-xs text-neutral-100 overflow-x-auto pt-8">
        <code>{code}</code>
      </pre>
      <button 
        onClick={handleCopy}
        className="absolute top-4 right-4 p-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 rounded-lg transition-all text-neutral-300 hover:text-white"
      >
        {copied ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Copy size={16} />}
      </button>
    </div>
  );
};

export const SetupGuide = ({ onBack }: SetupGuideProps) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="max-w-4xl mx-auto space-y-12 pb-20"
    >
      <button 
        onClick={onBack}
        className="flex items-center gap-2 text-neutral-500 hover:text-neutral-900 transition-colors group"
      >
        <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
        <span className="font-bold uppercase tracking-widest text-xs">Back to Dashboard</span>
      </button>

      <div className="space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-widest">
          <Cpu size={12} /> Local Hardware Acceleration
        </div>
        <h2 className="text-5xl font-display font-bold text-neutral-900 tracking-tight">Gaming PC Setup</h2>
        <p className="text-lg text-neutral-600 leading-relaxed max-w-2xl">
          Run the AI models on your own hardware to bypass cloud quotas and use the platform for <strong className="text-neutral-900 font-bold">FREE</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8">
        {/* Step 1 */}
        <div className="ai-card p-8 space-y-6">
          <div className="flex items-start gap-6">
            <div className="w-12 h-12 bg-neutral-100 text-neutral-900 rounded-2xl flex items-center justify-center shrink-0 border border-neutral-200 font-mono font-bold shadow-xs">
              <span className="text-xl font-display font-bold">01</span>
            </div>
            <div className="space-y-4 flex-grow">
              <h3 className="text-2xl font-bold flex items-center gap-3 text-neutral-900">
                <Terminal size={24} className="text-neutral-900" />
                Install AI Models
              </h3>
              <p className="text-neutral-600 text-sm">
                Install <a href="https://ollama.com" target="_blank" className="text-neutral-900 underline font-semibold inline-flex items-center gap-1">Ollama <ExternalLink size={12} /></a> for vision/text tasks:
              </p>
              <CodeBlock code="ollama pull llava" />
              <p className="text-neutral-600 text-sm mt-4">
                For <strong className="text-neutral-900 font-bold">Image Generation</strong>, install <a href="https://github.com/AUTOMATIC1111/stable-diffusion-webui" target="_blank" className="text-neutral-900 underline font-semibold inline-flex items-center gap-1">Stable Diffusion WebUI <ExternalLink size={12} /></a>. 
              </p>
              <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-3">
                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800">Important: Run Stable Diffusion with the <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-mono">--api</code> flag enabled to allow the bridge to connect.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="ai-card p-8 space-y-6">
          <div className="flex items-start gap-6">
            <div className="w-12 h-12 bg-neutral-100 text-neutral-900 rounded-2xl flex items-center justify-center shrink-0 border border-neutral-200 font-mono font-bold shadow-xs">
              <span className="text-xl font-display font-bold">02</span>
            </div>
            <div className="space-y-4 flex-grow">
              <h3 className="text-2xl font-bold flex items-center gap-3 text-neutral-900">
                <Settings size={24} className="text-neutral-900" />
                Start Local Proxy
              </h3>
              <p className="text-neutral-600 text-sm">
                Navigate to the <code className="bg-neutral-100 text-neutral-800 px-1 py-0.5 rounded font-mono">Key</code> folder in your project and start the bridge server:
              </p>
              <CodeBlock code="npm install&#10;node server.js" />
              <p className="text-xs text-neutral-500 italic font-mono">The server will start on port 3001.</p>
            </div>
          </div>
        </div>

        {/* Step 3 */}
        <div className="ai-card p-8 space-y-6">
          <div className="flex items-start gap-6">
            <div className="w-12 h-12 bg-neutral-100 text-neutral-900 rounded-2xl flex items-center justify-center shrink-0 border border-neutral-200 font-mono font-bold shadow-xs">
              <span className="text-xl font-display font-bold">03</span>
            </div>
            <div className="space-y-4 flex-grow">
              <h3 className="text-2xl font-bold flex items-center gap-3 text-neutral-900">
                <Globe size={24} className="text-neutral-900" />
                Create Secure Tunnel
              </h3>
              <p className="text-neutral-600 text-sm">
                Use <a href="https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" target="_blank" className="text-neutral-900 underline font-semibold inline-flex items-center gap-1">Cloudflare Tunnel <ExternalLink size={12} /></a> to connect your PC to the web app:
              </p>
              <CodeBlock code="cloudflared tunnel --url http://localhost:3001" />
              <p className="text-neutral-600 text-sm">
                Copy the URL provided (e.g., <code className="bg-neutral-100 text-neutral-800 px-1 py-0.5 rounded font-mono">https://xyz-abc.trycloudflare.com</code>).
              </p>
            </div>
          </div>
        </div>

        {/* Step 4 */}
        <div className="ai-card p-8 space-y-6">
          <div className="flex items-start gap-6">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center shrink-0 border border-emerald-200 font-mono font-bold shadow-xs">
              <span className="text-xl font-display font-bold">04</span>
            </div>
            <div className="space-y-4 flex-grow">
              <h3 className="text-2xl font-bold flex items-center gap-3 text-neutral-900">
                <CheckCircle2 size={24} className="text-emerald-600" />
                Final Configuration
              </h3>
              <p className="text-neutral-600 text-sm">
                Open the <strong className="text-neutral-900 font-bold">API Settings</strong> modal in the header and enter your Cloudflare URL and Proxy Key:
              </p>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-200">
                  <span className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Proxy URL</span>
                  <span className="text-xs font-bold text-neutral-900 font-mono">https://refinance-hunt-kit-lucas.trycloudflare.com</span>
                </div>
                <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-200">
                  <span className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Proxy Key</span>
                  <span className="text-xs font-bold text-neutral-900 font-mono">Your Secret Key</span>
                </div>
              </div>
              <p className="text-xs text-neutral-500 italic">
                Note: You can also set these via environment variables (VITE_LOCAL_PROXY_URL and VITE_LOCAL_PROXY_KEY).
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="p-8 bg-neutral-50 border border-neutral-200 rounded-3xl space-y-4">
        <h4 className="text-xl font-bold flex items-center gap-2 text-neutral-900">
          <Sparkles size={20} className="text-neutral-900" />
          Ready to Go!
        </h4>
        <p className="text-neutral-600 leading-relaxed text-sm">
          Once configured, refresh the app. You'll see the 🎮 Gaming PC badge in the header, and all generations will happen on your own hardware for free.
        </p>
        <Button onClick={onBack} className="mt-4">Return to Dashboard</Button>
      </div>
    </motion.div>
  );
};
