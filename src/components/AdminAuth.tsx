'use client';

import { useState, useEffect } from 'react';
import { ShieldCheck, Eye, EyeOff } from 'lucide-react';

export function useAdminAuth() {
  const [authed, setAuthed] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' })
      .then(res => res.json())
      .then(body => { setAuthed(body?.role === 'admin'); setChecked(true); })
      .catch(() => setChecked(true));
  }, []);

  const login = async (pin: string): Promise<true | false | 'config'> => {
    if (!pin || pin.length < 4) return false;
    const res = await fetch('/api/auth/admin', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    if (res.ok) {
      setAuthed(true);
      return true;
    }
    const body = await res.json().catch(() => null) as { error?: string } | null;
    if (body?.error === 'admin_pin_not_configured' || body?.error === 'session_not_configured') return 'config';
    return false;
  };

  const logout = () => {
    fetch('/api/auth/session', { method: 'POST', credentials: 'same-origin' })
      .finally(() => setAuthed(false));
  };

  return { authed, checked, login, logout };
}

export default function AdminAuthScreen({ onAuth }: { onAuth: (pin: string) => boolean | 'config' | Promise<boolean | 'config'> }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<'bad' | 'config' | null>(null);
  const [shake, setShake] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async () => {
    if (!password || password.length === 0) {
      setError('bad');
      setShake(true);
      setTimeout(() => { setShake(false); setError(null); }, 600);
      return;
    }
    const result = await onAuth(password);
    if (result === true) {
      setPassword('');
    } else {
      setError(result === 'config' ? 'config' : 'bad');
      setShake(true);
      setTimeout(() => { setShake(false); setPassword(''); setError(null); }, result === 'config' ? 2500 : 600);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', padding: 20,
    }}>
      <div style={{ background: 'white', borderRadius: 24, padding: '36px 28px', width: '100%', maxWidth: 360, textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.3)', animation: shake ? 'shake 0.4s' : 'none' }}>
        <div style={{ width: 64, height: 64, background: '#eff0ff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <ShieldCheck size={32} color="#6366f1" />
        </div>
        <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800 }}>관리자 인증</h2>
        <p style={{ margin: '0 0 28px', fontSize: 14, color: '#64748b' }}>암호를 입력하세요</p>

        {/* 입력 필드 */}
        <div style={{ position: 'relative', marginBottom: 20 }}>
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={e => {
              setPassword(e.target.value);
              setError(null);
            }}
            onKeyPress={handleKeyPress}
            placeholder="암호 입력"
            autoFocus
            style={{
              width: '100%',
              padding: '14px 40px 14px 14px',
              borderRadius: 12,
              border: `2px solid ${error ? '#ef4444' : '#e2e8f0'}`,
              fontSize: 16,
              fontWeight: 500,
              outline: 'none',
              transition: 'border 0.2s',
            }}
          />
          <button
            onClick={() => setShowPassword(!showPassword)}
            style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: 4,
              minHeight: 'unset',
            }}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        {/* 제출 버튼 */}
        <button
          onClick={handleSubmit}
          style={{
            width: '100%',
            padding: '14px',
            borderRadius: 12,
            border: 'none',
            background: password ? 'linear-gradient(135deg, #6366f1, #4f46e5)' : '#e2e8f0',
            color: password ? 'white' : '#94a3b8',
            fontSize: 15,
            fontWeight: 700,
            cursor: password ? 'pointer' : 'default',
            transition: 'all 0.2s',
            marginBottom: 12,
            minHeight: 'unset',
          }}
        >
          로그인
        </button>

        {error && <p style={{ color: '#ef4444', fontSize: 13, margin: 0, fontWeight: 600 }}>{error === 'config' ? '서버에 ADMIN_PIN 과 LMS_SESSION_SECRET 을 먼저 설정하세요' : '암호가 틀렸습니다'}</p>}
      </div>
      <style>{`
        @keyframes shake {
          0%,100%{transform:translateX(0)}
          20%,60%{transform:translateX(-8px)}
          40%,80%{transform:translateX(8px)}
        }
      `}</style>
    </div>
  );
}
