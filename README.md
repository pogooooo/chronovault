> **이전 버전 기록**
> 이 브랜치는 수업 당시의 소스 사본입니다. 실제 봉인 경로는 파일과 본문을 Base64로 변환하므로 비밀을 보호하지 못합니다. 개인 자료나 실제 지갑을 사용하지 마세요.
> [현재 버전과 검증 기록](https://github.com/pogooooo/chronovault/tree/main)을 확인하세요.

# CHRONOVAULT — 절대 열 수 없는 온체인 타임캡슐

## 기술 스택

| 계층 | 기술 |
|------|------|
| 프론트엔드 | Next.js 14 (App Router), TypeScript, Tailwind CSS |
| 3D 시각화 | React Three Fiber, Three.js |
| 블록체인 | Ethereum Sepolia Testnet, ethers.js v6 |
| 암호화 | Lit Protocol (datil-test 네트워크) |
| 분산 스토리지 | IPFS via Pinata |
| 스마트 컨트랙트 | Solidity 0.8.20, Hardhat |

## 시작하기

### 1. 의존성 설치
```bash
npm install
```

### 2. 환경변수 설정 (`.env.local`)
```
NEXT_PUBLIC_PINATA_API_KEY=...
PINATA_JWT=...
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...  # 배포 후 입력
NEXT_PUBLIC_CHAIN_ID=11155111
PRIVATE_KEY=...                     # 배포용 (절대 커밋 금지)
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/...
```

### 3. 스마트 컨트랙트 배포
```bash
npm run compile
npm run deploy:sepolia
# 출력된 주소를 NEXT_PUBLIC_CONTRACT_ADDRESS에 입력
```

### 4. 개발 서버 실행
```bash
npm run dev
# http://localhost:3000
```

## 핵심 설계 원칙

- **완전 불변성**: 생성 후 내용, 잠금 시간, 공유 대상 변경 불가
- **분산 암호화**: Lit Protocol MPC로 단일 장애점 없음
- **온체인 증명**: 개봉 시 `revealCapsule()` 트랜잭션으로 영구 기록
- **사용자 가스비 부담**: 생성/개봉 모두 사용자가 직접 MetaMask로 지불

## 라이브 데모

시간 설정 화면에서 **⚡ 1분 뒤 (데모)** 버튼으로 빠르게 테스트 가능.

## 디렉토리 구조

```
src/
├── app/          # Next.js App Router
├── components/
│   ├── 3d/       # Three.js 장면, 쇠사슬 상자
│   ├── dashboard/ # 캡슐 카드 그리드
│   ├── ui/       # 공통 버튼, 모달, 카드
│   ├── viewer/   # 타이머 뷰어 + 개봉 연출
│   └── wizard/   # 4단계 생성 마법사
├── hooks/        # useWallet, useCountdown
└── lib/          # contract.ts, ipfs.ts, lit.ts
contracts/
└── TimeCapsule.sol
```
