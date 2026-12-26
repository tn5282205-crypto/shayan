import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const ENV_TEMPLATE = `VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id`;

const RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    match /chats/{chatId} {
      allow read, write: if request.auth != null
        && request.auth.uid in resource.data.memberIds;
      allow create: if request.auth != null;
      match /messages/{messageId} {
        allow read, create: if request.auth != null;
      }
    }
  }
}`;

export function SetupGuideModal({ open, onClose }: SetupGuideModalProps) {
  const [copiedId, setCopiedId] = useState<'env' | 'rules' | null>(null);

  if (!open) return null;

  const copySnippet = async (id: 'env' | 'rules', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard may be restricted in some browsers
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111B21]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-[#E9EDEF] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#F0F2F5] border-b border-[#E9EDEF] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="setup-guide-title" className="text-base font-semibold text-[#111B21]">
              Connect your own free Firebase project
            </h2>
            <p className="text-xs text-[#667781] mt-0.5">
              VerveChat runs live right now on its built-in server. Follow these steps whenever you want to switch to Firebase.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="h-9 w-9 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto wa-scrollbar space-y-6 text-sm text-[#111B21]">
          <section className="space-y-2">
            <h3 className="font-semibold text-[15px]">01. Create a free Firebase project</h3>
            <p className="text-[#54656F] leading-relaxed">
              Open the Firebase Console (<span className="font-medium text-[#111B21]">console.firebase.google.com</span>), click <span className="font-medium text-[#111B21]">Add project</span>, name it, and stay on the free Spark plan.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold text-[15px]">02. Register a web app and copy your keys</h3>
            <p className="text-[#54656F] leading-relaxed">
              On the project overview page, click the Web icon (<code className="text-xs bg-[#F0F2F5] px-1.5 py-0.5 rounded">&lt;/&gt;</code>), give the app a nickname, and register it. Copy the six config values into your project environment variables (<code className="text-xs bg-[#F0F2F5] px-1.5 py-0.5 rounded">.env</code>):
            </p>
            <div className="relative rounded-xl bg-[#111B21] text-[#E9EDEF] p-4 font-mono text-xs overflow-x-auto">
              <button
                type="button"
                onClick={() => copySnippet('env', ENV_TEMPLATE)}
                className="absolute top-2.5 right-2.5 h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-sans inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'env' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedId === 'env' ? 'Copied' : 'Copy'}</span>
              </button>
              <pre className="pr-16 leading-relaxed">{ENV_TEMPLATE}</pre>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold text-[15px]">03. Enable Google Sign-In</h3>
            <p className="text-[#54656F] leading-relaxed">
              In the left menu go to <span className="font-medium text-[#111B21]">Build → Authentication → Get started</span>. Under <span className="font-medium text-[#111B21]">Sign-in method</span>, enable <span className="font-medium text-[#111B21]">Google</span>, select your support email, and click <span className="font-medium text-[#111B21]">Save</span>. Under <span className="font-medium text-[#111B21]">Settings → Authorized domains</span>, add your live app hostname so popups succeed.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold text-[15px]">04. Enable Firestore Database and Storage</h3>
            <p className="text-[#54656F] leading-relaxed">
              Go to <span className="font-medium text-[#111B21]">Build → Firestore Database → Create database</span> in production mode, pick a region close to your users, and paste starter rules like these under the <span className="font-medium text-[#111B21]">Rules</span> tab (review and tighten them before launching broadly):
            </p>
            <div className="relative rounded-xl bg-[#111B21] text-[#E9EDEF] p-4 font-mono text-xs overflow-x-auto">
              <button
                type="button"
                onClick={() => copySnippet('rules', RULES_SNIPPET)}
                className="absolute top-2.5 right-2.5 h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-sans inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'rules' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedId === 'rules' ? 'Copied' : 'Copy'}</span>
              </button>
              <pre className="pr-16 leading-relaxed">{RULES_SNIPPET}</pre>
            </div>
            <p className="text-[#54656F] leading-relaxed">
              Then open <span className="font-medium text-[#111B21]">Build → Storage</span> (note: Firebase Storage requires upgrading from Spark to the free-tier Blaze plan in newer projects) and allow authenticated reads/writes on <code className="text-xs bg-[#F0F2F5] px-1.5 py-0.5 rounded">chat-images/{'{chatId}'}/{'{file}'}</code>.
            </p>
          </section>
        </div>

        <div className="px-6 py-3.5 bg-[#F7F8FA] border-t border-[#E9EDEF] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
