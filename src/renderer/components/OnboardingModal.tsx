import React, { useState } from 'react';
import { Check, Key, Layers, Sparkles, UserCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';

export const OnboardingModal: React.FC = () => {
  const {
    showOnboarding,
    setShowOnboarding,
    brands,
    templates,
    settings,
    setActiveBrandId,
    setActiveTab,
    refreshAll,
    toast,
  } = useApp();

  const [step, setStep] = useState(0);
  const [apiKey, setApiKey] = useState('');
  const [selectedBrand, setSelectedBrand] = useState(settings?.defaultBrandId || 'brand-khamosh-alfaaz');
  const [selectedTemplate, setSelectedTemplate] = useState(settings?.defaultTemplateId || 'tpl-dark-gold');

  if (!showOnboarding) return null;

  const finish = async (openEditor = false) => {
    await api.settings.save({
      ...(apiKey.trim() ? { geminiApiKey: apiKey.trim() } : {}),
      defaultBrandId: selectedBrand,
      defaultTemplateId: selectedTemplate,
      onboardingCompleted: true,
    });
    setActiveBrandId(selectedBrand);
    await refreshAll();
    setShowOnboarding(false);
    if (openEditor) setActiveTab('editor');
    toast('Welcome to QuoteForge! You are ready to create.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-gold-400" />
            <h2 className="text-lg font-bold text-zinc-100">Welcome to QuoteForge</h2>
          </div>
          <button onClick={() => finish(false)} className="text-zinc-500 hover:text-zinc-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 mb-6">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-gold-500' : 'bg-surface-700'}`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-gold-400">
              <Key className="w-6 h-6" />
              <h3 className="text-base font-semibold text-zinc-100">Step 1: Optional Gemini AI Key</h3>
            </div>
            <p className="text-sm text-zinc-400">
              QuoteForge works 100% offline. Add a Google Gemini API key if you want AI quote generation, auto-highlighting, and captions (encrypted locally). Free Pollinations AI images work without any key.
            </p>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste Gemini API Key (optional)..."
              className="w-full px-3 py-2.5 rounded-xl bg-surface-950 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-gold-500"
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-gold-400">
              <UserCheck className="w-6 h-6" />
              <h3 className="text-base font-semibold text-zinc-100">Step 2: Choose Default Brand Profile</h3>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {brands.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBrand(b.id)}
                  className={`flex items-center justify-between p-3 rounded-xl border text-left ${
                    selectedBrand === b.id
                      ? 'border-gold-500 bg-gold-500/10'
                      : 'border-zinc-800 bg-surface-950 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <div className="font-medium text-zinc-100" style={{ fontFamily: b.fontFamily, color: b.color }}>
                      {b.name}
                    </div>
                    <div className="text-xs text-zinc-500">Position: {b.position}</div>
                  </div>
                  {selectedBrand === b.id && <Check className="w-4 h-4 text-gold-400" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-gold-400">
              <Layers className="w-6 h-6" />
              <h3 className="text-base font-semibold text-zinc-100">Step 3: Pick Default Card Template</h3>
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {templates.slice(0, 8).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTemplate(t.id)}
                  className={`p-3 rounded-xl border text-left ${
                    selectedTemplate === t.id
                      ? 'border-gold-500 bg-gold-500/10'
                      : 'border-zinc-800 bg-surface-950 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-sm font-medium text-zinc-100 truncate">{t.name}</div>
                  <div className="text-xs text-zinc-500">
                    {t.canvasWidth}×{t.canvasHeight}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-gold-400">
              <Sparkles className="w-6 h-6" />
              <h3 className="text-base font-semibold text-zinc-100">Step 4: Create Your First Card</h3>
            </div>
            <p className="text-sm text-zinc-400">
              We&apos;ve seeded 30 quotes (including &quot;Pure soul always wins in the end.&quot;), 12 templates, 20 offline backgrounds, and your &quot;Khamosh Alfaaz&quot; brand profile. Jump into the Editor to customize &amp; export!
            </p>
          </div>
        )}

        <div className="flex items-center justify-between mt-6 pt-4 border-t border-zinc-800">
          <button
            onClick={() => finish(false)}
            className="text-xs text-zinc-500 hover:text-zinc-300"
          >
            Skip Tour
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="px-4 py-2 rounded-xl bg-surface-800 text-zinc-200 text-sm hover:bg-surface-700"
              >
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                onClick={() => setStep((s) => s + 1)}
                className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-sm hover:bg-gold-400"
              >
                Next
              </button>
            ) : (
              <button
                onClick={() => finish(true)}
                className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-sm hover:bg-gold-400"
              >
                Open Card Editor
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
