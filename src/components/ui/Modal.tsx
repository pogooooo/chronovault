'use client';
import { ReactNode, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ModalProps {
  isOpen: boolean;
  onClose?: () => void;
  title?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Modal({ isOpen, onClose, title, children, size = 'md' }: ModalProps) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const widths = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl' };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
          <motion.div className="absolute inset-0 bg-[#091413]/80 backdrop-blur-md" onClick={onClose} />
          <motion.div
            className={`relative w-full ${widths[size]} rounded-2xl overflow-hidden`}
            style={{
              background: 'rgba(13, 32, 25, 0.97)',
              border: '1px solid rgba(64, 138, 113, 0.3)',
              boxShadow: '0 24px 80px rgba(0,0,0,0.7), inset 0 1px 0 rgba(176,228,204,0.04)',
            }}
            initial={{ scale: 0.92, opacity: 0, y: 8 }}
            animate={{ scale: 1,    opacity: 1, y: 0 }}
            exit={{   scale: 0.92, opacity: 0, y: 8 }}
            transition={{ type: 'spring', damping: 22, stiffness: 300 }}
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(64,138,113,0.4)] to-transparent" />
            <div className="p-6">
              {title && (
                <h2 className="font-sans font-semibold text-base text-[#B0E4CC] mb-5">{title}</h2>
              )}
              {onClose && (
                <button
                  onClick={onClose}
                  className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[rgba(176,228,204,0.3)] hover:text-[#B0E4CC] hover:bg-[rgba(64,138,113,0.1)] transition-all"
                >
                  ✕
                </button>
              )}
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
