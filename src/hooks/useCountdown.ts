'use client';
import { useState, useEffect } from 'react';

export interface CountdownResult {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
  isExpired: boolean;
  totalMs: number;
  formatted: string;
}

export function useCountdown(unlockTime: number): CountdownResult {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(interval);
  }, []);

  const totalMs = Math.max(0, unlockTime * 1000 - now);
  const isExpired = totalMs === 0;

  const days = Math.floor(totalMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((totalMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((totalMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((totalMs % (1000 * 60)) / 1000);
  const milliseconds = Math.floor((totalMs % 1000) / 10);

  const pad = (n: number, digits = 2) => String(n).padStart(digits, '0');
  const formatted = days > 0
    ? `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
    : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(milliseconds)}`;

  return { days, hours, minutes, seconds, milliseconds, isExpired, totalMs, formatted };
}
