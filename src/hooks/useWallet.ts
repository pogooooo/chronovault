'use client';
import { useState, useEffect, useCallback } from 'react';
import { getSepoliaBalance, CHAIN_ID } from '@/lib/contract';

export interface WalletState {
  address: string | null;
  balance: string | null;
  isConnecting: boolean;
  isConnected: boolean;
  isWrongNetwork: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  refreshBalance: () => Promise<void>;
}

export function useWallet(): WalletState {
  const [address, setAddress] = useState<string | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isWrongNetwork, setIsWrongNetwork] = useState(false);

  const refreshBalance = useCallback(async () => {
    if (!address) return;
    try {
      // 항상 Sepolia RPC로 직접 조회 (MetaMask 현재 네트워크 무관)
      const bal = await getSepoliaBalance(address);
      setBalance(parseFloat(bal).toFixed(4)); // getSepoliaBalance는 이미 6자리 반환, 여기서 4자리로 표시
    } catch {
      setBalance('0.0000');
    }
  }, [address]);

  const checkNetwork = useCallback(async () => {
    if (!window.ethereum) return;
    const chainId = await window.ethereum.request({ method: 'eth_chainId' });
    setIsWrongNetwork(parseInt(chainId, 16) !== CHAIN_ID);
  }, []);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      alert('MetaMask를 설치해 주세요.\nhttps://metamask.io');
      return;
    }
    setIsConnecting(true);
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' }) as string[];
      setAddress(accounts[0]);
      await checkNetwork();
    } catch (err) {
      console.error('Wallet connect error:', err);
    } finally {
      setIsConnecting(false);
    }
  }, [checkNetwork]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setBalance(null);
  }, []);

  useEffect(() => {
    if (address) {
      refreshBalance();
    }
  }, [address, refreshBalance]);

  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts: string[]) => {
      if (accounts.length === 0) disconnect();
      else setAddress(accounts[0]);
    };
    const handleChainChanged = () => checkNetwork();

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    // Auto-reconnect if previously connected
    window.ethereum.request({ method: 'eth_accounts' }).then((accounts: string[]) => {
      if (accounts.length > 0) {
        setAddress(accounts[0]);
        checkNetwork();
      }
    }).catch(() => {});

    return () => {
      window.ethereum?.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum?.removeListener('chainChanged', handleChainChanged);
    };
  }, [disconnect, checkNetwork]);

  return {
    address,
    balance,
    isConnecting,
    isConnected: !!address,
    isWrongNetwork,
    connect,
    disconnect,
    refreshBalance,
  };
}
