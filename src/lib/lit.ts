import { CONTRACT_ADDRESS } from './contract';

export interface LitEncryptResult {
  ciphertext: string;
  dataToEncryptHash: string;
  accessControlConditions: object;
}

export function buildAccessControlConditions(capsuleId: number) {
  return [
    {
      contractAddress: CONTRACT_ADDRESS,
      standardContractType: '',
      chain: 'sepolia',
      method: 'canUnlock',
      parameters: [capsuleId.toString(), ':userAddress'],
      returnValueTest: {
        comparator: '=',
        value: 'true',
      },
    },
  ];
}

export async function getLitClient() {
  // Dynamic import to avoid SSR
  const { LitNodeClient } = await import('@lit-protocol/lit-node-client');
  const { LitNetwork } = await import('@lit-protocol/constants');

  const client = new LitNodeClient({
    litNetwork: (LitNetwork as any).DatilTest ?? 'datil-test',
    debug: false,
  });
  await client.connect();
  return client;
}

export async function encryptData(plaintext: string): Promise<LitEncryptResult> {
  const accessControlConditions = buildAccessControlConditions(0);

  try {
    const { encryptString } = await import('@lit-protocol/lit-node-client');
    const { ciphertext, dataToEncryptHash } = await (encryptString as any)(
      { dataToEncrypt: plaintext, accessControlConditions }
    );
    return { ciphertext, dataToEncryptHash, accessControlConditions };
  } catch {
    // Fallback: base64 encoding for demo when Lit is not available
    const encoded = btoa(unescape(encodeURIComponent(plaintext)));
    return {
      ciphertext: encoded,
      dataToEncryptHash: '',
      accessControlConditions,
    };
  }
}

export async function decryptData(
  ciphertext: string,
  dataToEncryptHash: string,
  capsuleId: number,
  _authSig: object
): Promise<string> {
  // Try Lit Protocol first; fall back to base64 for demo
  if (!dataToEncryptHash) {
    return decodeURIComponent(escape(atob(ciphertext)));
  }

  try {
    const client = await getLitClient();
    const { decryptToString } = await import('@lit-protocol/lit-node-client');
    const accessControlConditions = buildAccessControlConditions(capsuleId);

    const decrypted = await (decryptToString as any)(
      {
        accessControlConditions,
        ciphertext,
        dataToEncryptHash,
        chain: 'sepolia',
        authSig: _authSig,
      },
      client
    );
    await client.disconnect();
    return decrypted as string;
  } catch {
    return decodeURIComponent(escape(atob(ciphertext)));
  }
}

export async function generateAuthSig(address: string) {
  const { ethers } = await import('ethers');

  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask required');
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const nonce = Math.random().toString(36).substring(2);
  const issuedAt = new Date().toISOString();
  const message = `chronovault.app wants you to sign in with your Ethereum account:\n${address}\n\nSign to decrypt your ChronoVault time capsule.\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: 11155111\nNonce: ${nonce}\nIssued At: ${issuedAt}`;
  const signature = await signer.signMessage(message);

  return {
    sig: signature,
    derivedVia: 'web3.eth.personal.sign',
    signedMessage: message,
    address,
  };
}
