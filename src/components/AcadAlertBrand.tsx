import React, { useState } from 'react';
import logoEmblemImg from '../assets/images/acadalert_logo_emblem_1795843636268.jpg';
import heroCharactersImg from '../assets/images/acadalert_hero_characters_1795843637897.jpg';
import mentorMascotImg from '../assets/images/acadalert_mentor_mascot_1795843637163.jpg';
import alertCharactersImg from '../assets/images/acadalert_alert_characters_1795843638166.jpg';

export const ACADALERT_ASSETS = {
  logoEmblem: logoEmblemImg,
  heroCharacters: heroCharactersImg,
  mentorMascot: mentorMascotImg,
  alertCharacters: alertCharactersImg,
};

export function AcadAlertLogo({
  size = 'md',
  showTagline = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'lg'
      ? { box: 'w-16 h-16 rounded-2xl', title: 'text-4xl sm:text-5xl', bell: 22, sub: 'text-xs' }
      : size === 'md'
      ? { box: 'w-12 h-12 rounded-xl', title: 'text-2xl', bell: 18, sub: 'text-[11px]' }
      : { box: 'w-10 h-10 rounded-xl', title: 'text-xl', bell: 15, sub: 'text-[10px]' };

  return (
    <div className="inline-flex items-center gap-3.5 select-none">
      {/* Multi-color Cartoon Mascot Emblem */}
      <div
        className={`${dims.box} shrink-0 p-[2px] shadow-lg`}
        style={{
          background:
            'linear-gradient(135deg, #22D3EE 0%, #A78BFA 35%, #F43F5E 70%, #F59E0B 100%)',
        }}
      >
        <div className="w-full h-full rounded-[inherit] overflow-hidden bg-[#0F172A] flex items-center justify-center">
          {!imgFailed ? (
            <img
              src={logoEmblemImg}
              alt="AcadAlert Owl Mascot Emblem"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <svg
              viewBox="0 0 40 40"
              className="w-4/5 h-4/5"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="acadFallbackGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#22D3EE" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#F43F5E" />
                </linearGradient>
              </defs>
              <path
                d="M20 6c-6 0-10 4.5-10 10.5V24l-3 4h26l-3-4v-7.5C30 10.5 26 6 20 6z"
                fill="url(#acadFallbackGrad)"
              />
              <circle cx="20" cy="31.5" r="3" fill="#FDE047" />
            </svg>
          )}
        </div>
      </div>

      {/* Custom Multi-Color AcadAlert Wordmark */}
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`${dims.title} font-extrabold tracking-tight leading-none`}
            style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}
          >
            <span className="bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#10B981] bg-clip-text text-transparent">
              Acad
            </span>
            <span className="bg-gradient-to-r from-[#F59E0B] via-[#FB7185] to-[#F43F5E] bg-clip-text text-transparent">
              Alert
            </span>
          </span>
          {/* Crisp SVG Alert Spark Icon */}
          <svg
            width={dims.bell}
            height={dims.bell}
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <path
              d="M12 2.5L14.3 7.8L20 8.5L15.7 12.4L16.9 18L12 15.1L7.1 18L8.3 12.4L4 8.5L9.7 7.8L12 2.5Z"
              fill="#F59E0B"
              stroke="#FDE68A"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {showTagline && (
          <div
            className={`${dims.sub} font-mono-code uppercase tracking-[0.14em] text-[#22D3EE] mt-1.5`}
          >
            Student Attendance · Risk Alerts · AI Mentor
          </div>
        )}
      </div>
    </div>
  );
}
