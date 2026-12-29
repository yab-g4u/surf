"use client";

import { useState } from "react";
import { Sliders, Check, User, MapPin, X, RotateCcw } from "lucide-react";

interface PersonalizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole: string;
  onUpdateRole: (role: string) => void;
  userLocation: string;
  onUpdateLocation: (loc: string) => void;
  userInterests: string[];
  onUpdateInterests: (interests: string[]) => void;
  personalizationEnabled: boolean;
  onTogglePersonalization: (enabled: boolean) => void;
}

const ROLES = [
  "Software & AI Engineer",
  "Systems & Infrastructure Engineer",
  "Backend / Cloud / SRE",
  "Frontend / Mobile / Graphics",
  "Researcher / Student"
];

const LOCATIONS = [
  "Global Remote",
  "Addis Ababa, Ethiopia",
  "Nairobi, Kenya",
  "East Africa (Remote)"
];

const ALL_INTERESTS = [
  "Systems",
  "Distributed Systems",
  "Databases",
  "Compilers",
  "Linux",
  "Networking",
  "Backend",
  "Kubernetes",
  "Security",
  "Observability",
  "Frontend",
  "TypeScript",
  "WebGPU",
  "AI",
  "LLMs",
  "Inference",
  "RAG",
  "Fine-Tuning",
  "MLOps",
  "Open Source",
  "Rust",
  "Go",
  "Python",
  "Hackathons"
];

export function PersonalizationModal({
  isOpen,
  onClose,
  userRole,
  onUpdateRole,
  userLocation,
  onUpdateLocation,
  userInterests,
  onUpdateInterests,
  personalizationEnabled,
  onTogglePersonalization
}: PersonalizationModalProps) {
  if (!isOpen) return null;

  const toggleInterest = (item: string) => {
    const exists = userInterests.some((i) => i.toLowerCase() === item.toLowerCase());
    if (exists) {
      onUpdateInterests(userInterests.filter((i) => i.toLowerCase() !== item.toLowerCase()));
    } else {
      onUpdateInterests([...userInterests, item]);
    }
  };

  const handleReset = () => {
    onUpdateRole("AI Engineer");
    onUpdateLocation("Addis Ababa, Ethiopia");
    onUpdateInterests(["AI", "Python", "Remote", "Africa", "Hackathons", "Agents"]);
    onTogglePersonalization(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-command animate-fade-in">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-zinc-700" />
            <div>
              <h2 className="text-base font-bold text-zinc-950">
                Personalization Profile
              </h2>
              <p className="text-xs text-zinc-500">
                Calibrate how Surf re-ranks opportunities, projects, and discussions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 p-1 text-zinc-400 hover:text-zinc-700 hover:border-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 text-xs">
          {/* Active Personalization Switch */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <div>
              <span className="font-semibold text-zinc-900 block">
                Personalized Relevance Boost
              </span>
              <span className="text-[11px] text-zinc-500">
                Elevates matching opportunities and hackathons without distorting hybrid RRF
              </span>
            </div>
            <button
              type="button"
              onClick={() => onTogglePersonalization(!personalizationEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                personalizationEnabled ? "bg-zinc-900" : "bg-zinc-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  personalizationEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Primary Developer Role */}
          <div>
            <label className="block font-semibold text-zinc-800 mb-1.5 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-zinc-500" />
              <span>Primary Technical Role</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateRole(r)}
                  className={`rounded-lg border px-3 py-1.5 transition ${
                    userRole === r
                      ? "border-zinc-900 bg-zinc-900 font-medium text-white shadow-subtle"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Region / Geographic Anchor */}
          <div>
            <label className="block font-semibold text-zinc-800 mb-1.5 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-zinc-500" />
              <span>Primary Location / Focus Hub</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onUpdateLocation(loc)}
                  className={`rounded-lg border px-3 py-1.5 transition ${
                    userLocation === loc
                      ? "border-zinc-900 bg-zinc-900 font-medium text-white shadow-subtle"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          {/* Interest Sensors */}
          <div>
            <label className="block font-semibold text-zinc-800 mb-1.5">
              Tracked Technical Interests
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
              {ALL_INTERESTS.map((interest) => {
                const active = userInterests.some(
                  (i) => i.toLowerCase() === interest.toLowerCase()
                );
                return (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => toggleInterest(interest)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 transition ${
                      active
                        ? "border-zinc-900 bg-zinc-900 font-medium text-white shadow-subtle"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                    <span>{interest}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-6 flex items-center justify-between border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset to defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition shadow-subtle"
          >
            Apply Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
