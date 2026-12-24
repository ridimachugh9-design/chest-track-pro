import React, { useState } from 'react';
import { Plus, Trash2, User, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

export const AthleteProfilePage: React.FC = () => {
  const { athletes, activeAthlete, sessions, refreshAthletes, refreshAnalytics, showToast } = useApp();
  const [name, setName] = useState('');
  const [age, setAge] = useState('22');
  const [sport, setSport] = useState('Running');
  const [gender, setGender] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [experience, setExperience] = useState('intermediate');
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await api.createAthlete({
        name: name.trim(),
        age: age ? Number(age) : null,
        sport: sport.trim() || null,
        gender: gender.trim() || null,
        height_cm: heightCm ? Number(heightCm) : null,
        weight_kg: weightKg ? Number(weightKg) : null,
        experience_level: experience,
      });
      setName('');
      await refreshAthletes();
      showToast('Athlete profile created.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create profile.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSelect = async (id: number) => {
    await api.selectActiveAthlete(id);
    await Promise.all([refreshAthletes(), refreshAnalytics()]);
    showToast('Active athlete switched.', 'info');
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteAthlete(id);
      await Promise.all([refreshAthletes(), refreshAnalytics()]);
      showToast('Athlete profile removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot delete athlete.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <User className="w-6 h-6 text-cyan-400" /> Athlete Profiles
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Manage multiple athlete profiles with independent personal baselines and workout session histories.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Profile cards */}
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {athletes.map((a) => {
            const isActive = activeAthlete?.id === a.id;
            const sessCount = sessions.filter((s) => s.athlete_id === a.id).length;
            return (
              <div
                key={a.id}
                className={`ctp-card rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  isActive ? 'ctp-athlete-active border-cyan-400/50 shadow-lg shadow-cyan-500/10' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-white text-base">{a.name}</h2>
                      <p className="text-xs text-cyan-300 mt-0.5">{a.sport || 'General Athlete'}</p>
                    </div>
                    {isActive && (
                      <span className="ctp-badge-active flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4 text-xs">
                    <div className="rounded-lg bg-[#071026] p-2">
                      <div className="text-[10px] text-slate-500">Age</div>
                      <div className="font-mono text-white">{a.age ?? '--'}</div>
                    </div>
                    <div className="rounded-lg bg-[#071026] p-2">
                      <div className="text-[10px] text-slate-500">Ht / Wt</div>
                      <div className="font-mono text-white text-[11px]">
                        {a.height_cm ?? '--'}/{a.weight_kg ?? '--'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#071026] p-2">
                      <div className="text-[10px] text-slate-500">Sessions</div>
                      <div className="font-mono text-white">{sessCount}</div>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-[#071026] border border-sky-400/12 p-3 text-[11px] space-y-1">
                    <div className="font-semibold text-slate-300">Personal Baseline</div>
                    <div className="flex justify-between text-slate-400">
                      <span>Resting HR: <span className="text-white font-mono">{a.baseline_resting_hr ?? '--'} BPM</span></span>
                      <span>HRV: <span className="text-white font-mono">{a.baseline_hrv_rmssd ?? '--'} ms</span></span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Breathing: <span className="text-white font-mono">{a.baseline_breathing_rate ?? '--'} br/m</span></span>
                      <span>Calibrations: <span className="text-white font-mono">{a.baseline_sessions_count}</span></span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isActive && (
                    <button
                      onClick={() => void handleSelect(a.id)}
                      className="flex-1 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold cursor-pointer"
                    >
                      Set Active
                    </button>
                  )}
                  {athletes.length > 1 && (
                    <button
                      onClick={() => void handleDelete(a.id)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Athlete Form */}
        <form onSubmit={handleCreate} className="ctp-card rounded-2xl p-5 space-y-3 h-fit">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" /> Add Athlete Profile
          </h2>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Full Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rohan Verma"
              className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Age</label>
              <input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Gender (opt)</label>
              <input value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Sport</label>
            <input value={sport} onChange={(e) => setSport(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Height cm (opt)</label>
              <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Weight kg (opt)</label>
              <input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Training Experience</label>
            <select
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="elite">Elite</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            {creating ? 'Creating...' : 'Create Athlete Profile'}
          </button>
        </form>
      </div>
    </div>
  );
};
