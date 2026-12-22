'use client';
import { useState } from 'react';
import { addMinutes, format } from 'date-fns';

interface Step2Props {
  unlockTime: Date | null;
  onChange: (date: Date) => void;
}

const QUICK_PRESETS = [
  { label: '5분 뒤 (데모)', minutes: 5 },
  { label: '1시간 뒤',     minutes: 60 },
  { label: '1일 뒤',       minutes: 60 * 24 },
  { label: '1주일 뒤',     minutes: 60 * 24 * 7 },
  { label: '1개월 뒤',     minutes: 60 * 24 * 30 },
  { label: '1년 뒤',       minutes: 60 * 24 * 365 },
];

export function Step2Time({ unlockTime, onChange }: Step2Props) {
  const [timeInput, setTimeInput]       = useState('00:00');
  const [selectedDate, setSelectedDate] = useState<Date | null>(unlockTime);
  const [calendarInput, setCalendarInput] = useState(
    unlockTime ? format(unlockTime, 'yyyy-MM-dd') : ''
  );

  const applyDateTime = (dateStr: string, timeStr: string) => {
    const combined = new Date(`${dateStr}T${timeStr}:00`);
    if (isNaN(combined.getTime())) return;
    setSelectedDate(combined);
    onChange(combined);
  };

  return (
    <div className="space-y-5">
      {/* Notice */}
      <div className="flex gap-2.5 p-3.5 rounded-xl border border-white/8 bg-white/[0.02]">
        <span className="text-white/30 text-sm shrink-0">⚠</span>
        <p className="text-white/40 font-sans text-xs leading-relaxed">
          설정된 시간은 생성 이후 절대 변경하거나 연장할 수 없습니다.
        </p>
      </div>

      {/* Quick presets */}
      <div className="space-y-2">
        <label className="block text-xs text-white/30 font-sans uppercase tracking-wider">빠른 설정</label>
        <div className="grid grid-cols-3 gap-2">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() => {
                const d = addMinutes(new Date(), preset.minutes);
                const dateStr = format(d, 'yyyy-MM-dd');
                const timeStr = format(d, 'HH:mm');
                setSelectedDate(d);
                setCalendarInput(dateStr);
                setTimeInput(timeStr);
                onChange(d);
              }}
              className="text-xs font-sans py-2 px-3 rounded-lg border border-white/8 text-white/40 hover:border-white/20 hover:text-white/70 hover:bg-white/[0.03] transition-all"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Date */}
      <div className="space-y-1.5">
        <label className="block text-xs text-white/30 font-sans uppercase tracking-wider">날짜</label>
        <input
          type="date"
          value={calendarInput}
          min={format(new Date(), 'yyyy-MM-dd')}
          onChange={e => {
            setCalendarInput(e.target.value);
            applyDateTime(e.target.value, timeInput);
          }}
          className="cv-input"
          style={{ colorScheme: 'dark' }}
        />
      </div>

      {/* Time */}
      <div className="space-y-1.5">
        <label className="block text-xs text-white/30 font-sans uppercase tracking-wider">시간</label>
        <input
          type="time"
          value={timeInput}
          onChange={e => {
            setTimeInput(e.target.value);
            if (calendarInput) applyDateTime(calendarInput, e.target.value);
          }}
          className="cv-input"
          style={{ colorScheme: 'dark' }}
        />
      </div>

      {/* Result */}
      {selectedDate && !isNaN(selectedDate.getTime()) && (
        <div className="rounded-xl border border-neon-cyan/25 bg-neon-cyan/[0.04] p-4 text-center">
          <p className="text-white/30 text-xs font-sans uppercase tracking-wider mb-1.5">개봉 예정</p>
          <p className="text-neon-cyan font-display text-lg">
            {format(selectedDate, 'yyyy년 MM월 dd일 HH:mm')}
          </p>
        </div>
      )}
    </div>
  );
}
