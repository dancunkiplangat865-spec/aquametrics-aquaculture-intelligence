import React, { useState } from 'react';
import { Save, RotateCcw, ShieldCheck } from 'lucide-react';
import type { AuthSessionUser, WaterThresholds } from '../../types/aquametrics';
import { DEFAULT_WATER_THRESHOLDS } from '../../data/syntheticWorkbook';
import { Panel, SectionIntro } from '../ui/Primitives';

export function SettingsPage({
  user,
  thresholds,
  onSaveThresholds,
  supabaseConfigured,
}: {
  user: AuthSessionUser;
  thresholds: WaterThresholds;
  onSaveThresholds: (next: WaterThresholds) => void;
  supabaseConfigured: boolean;
}) {
  const [draft, setDraft] = useState<WaterThresholds>(thresholds);
  const [savedMsg, setSavedMsg] = useState('');

  const applyPreset = (preset: WaterThresholds) => {
    setDraft(preset);
    setSavedMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveThresholds(draft);
    setSavedMsg('Water-quality warning thresholds updated for the active workspace session.');
  };

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Workspace Settings & Threshold Configuration"
        description="Configure species-appropriate water-quality warning thresholds and review session security details."
      />

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-8"
          title="Configurable Water-Quality Thresholds"
          subtitle="Operational reference guides vary by species, temperature regime, and farming system"
        >
          <div className="flex flex-wrap gap-2 mb-5">
            {DEFAULT_WATER_THRESHOLDS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`px-3 py-1.5 text-[12px] font-medium rounded-md border transition-colors ${
                  draft.label === preset.label
                    ? 'bg-[#EDF7F5] border-[#248A78] text-[#164E56]'
                    : 'bg-white border-[#DCE5E5] text-[#435B66] hover:text-[#102A36]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">
                  Profile label
                </label>
                <input
                  type="text"
                  value={draft.label}
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  className="w-full px-3 py-2 text-[13px] border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">
                  Species context
                </label>
                <input
                  type="text"
                  value={draft.speciesContext}
                  onChange={(e) => setDraft({ ...draft, speciesContext: e.target.value })}
                  className="w-full px-3 py-2 text-[13px] border border-[#DCE5E5] rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">DO Warning (mg/L)</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.doMinWarning}
                  onChange={(e) => setDraft({ ...draft, doMinWarning: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">DO Critical (mg/L)</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.doMinCritical}
                  onChange={(e) => setDraft({ ...draft, doMinCritical: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">pH Min</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.phMin}
                  onChange={(e) => setDraft({ ...draft, phMin: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">pH Max</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.phMax}
                  onChange={(e) => setDraft({ ...draft, phMax: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">Temp Min (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  value={draft.tempMin}
                  onChange={(e) => setDraft({ ...draft, tempMin: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">Temp Max (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  value={draft.tempMax}
                  onChange={(e) => setDraft({ ...draft, tempMax: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">Ammonia Warn</label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.ammoniaMaxWarning}
                  onChange={(e) => setDraft({ ...draft, ammoniaMaxWarning: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#102A36] mb-1">Ammonia Crit</label>
                <input
                  type="number"
                  step="0.01"
                  value={draft.ammoniaMaxCritical}
                  onChange={(e) => setDraft({ ...draft, ammoniaMaxCritical: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 text-[13px] font-mono border border-[#DCE5E5] rounded-md"
                />
              </div>
            </div>

            {savedMsg && <p className="text-[12.5px] text-[#1A7A5E]" role="status">{savedMsg}</p>}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#164E56] hover:bg-[#102A36] rounded-md"
              >
                <Save className="w-3.5 h-3.5" />
                Apply Thresholds
              </button>
              <button
                type="button"
                onClick={() => applyPreset(DEFAULT_WATER_THRESHOLDS[0])}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#435B66] bg-white border border-[#DCE5E5] rounded-md hover:text-[#102A36]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>
          </form>
        </Panel>

        <Panel className="lg:col-span-4" title="Session & Security Summary">
          <div className="space-y-4 text-[12.5px] text-[#435B66]">
            <dl className="space-y-2.5 pb-4 border-b border-[#E6EEEE]">
              <div>
                <dt className="text-[#647B86]">Signed-in User</dt>
                <dd className="font-medium text-[#102A36] mt-0.5">{user.fullName}</dd>
              </div>
              <div>
                <dt className="text-[#647B86]">Email</dt>
                <dd className="font-mono text-[#102A36] mt-0.5">{user.email}</dd>
              </div>
              <div>
                <dt className="text-[#647B86]">Workspace Role</dt>
                <dd className="font-medium text-[#102A36] mt-0.5 capitalize">
                  {user.role}
                  {user.roleSource ? ` (${user.roleSource.replace(/_/g, ' ')})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[#647B86]">Supabase Credentials</dt>
                <dd className="font-medium text-[#102A36] mt-0.5">
                  {supabaseConfigured ? 'Configured on server' : 'Not configured yet'}
                </dd>
              </div>
            </dl>
            <div className="flex items-start gap-2 text-[12px] text-[#516873] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
              <span>
                Short-lived access tokens stay in memory only. Persistent sign-in across page
                refreshes uses a server-managed HttpOnly refresh cookie protected against cross-site
                requests.
              </span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
