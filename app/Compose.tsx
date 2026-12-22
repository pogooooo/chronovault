import { useState, type FormEvent } from 'react';
import {
  CalendarDays,
  ArrowRight,
  ImagePlus,
  KeyRound,
  LockKeyhole,
  Trash2,
  UserRound,
  Wallet,
} from 'lucide-react';
import { getAddress, ZeroAddress } from 'ethers';
import { epoch, checkTime, type Letter, makePayload } from '../lib/shared';
import { checkPassword } from '../lib/box';

export const day = (n: number) =>
  new Date(n * 1000).toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
const dateInput = (n: number) =>
  new Date(n * 1000 - new Date(n * 1000).getTimezoneOffset() * 60000).toISOString().slice(0, 19);

async function photo(file: File) {
  if (file.size > 1048576 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('1 MB 이하의 JPG, PNG, WebP 파일만 담을 수 있어요.');
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(Error('사진을 읽지 못했어요.'));
    r.readAsDataURL(file);
  });
  makePayload({ title: '사진', body: '', image: data });
  const img = new Image();
  img.src = data;
  await img.decode().catch(() => {
    throw Error('올바른 사진 파일인지 확인해 주세요.');
  });
  if (img.naturalWidth * img.naturalHeight > 20000000)
    throw Error('사진 해상도를 2천만 화소 이하로 줄여 주세요.');
  // Re-encode a still frame so file metadata, including GPS tags, is not carried into the capsule.
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/webp', 0.86);
  if (url.length > 1398130) throw Error('변환한 사진이 너무 커요. 해상도를 조금 줄여 주세요.');
  return url;
}
type Props = {
  user: string;
  live: boolean;
  busy: boolean;
  run: (work: () => Promise<void>) => Promise<void>;
  send: (letter: Letter, to: string, time: number, pass: string) => Promise<void>;
  close: () => void;
  clear: () => void;
  dirty: () => void;
};
const titles = ['편지와 사진', '받는 사람', '개봉 시각', '봉인 전 확인'];
export default function Compose({ user, live, busy, run, send, close, clear, dirty }: Props) {
  const [step, setStep] = useState(0);
  const [letter, setLetter] = useState<Letter>({ title: '', body: '' });
  const [to, setTo] = useState(user);
  const [personal, setPersonal] = useState(true);
  const [time, setTime] = useState(() => dateInput(epoch() + 86400));
  const [shortDemo, setShortDemo] = useState(false);
  const [pass, setPass] = useState(''),
    [repeat, setRepeat] = useState('');
  const unlockAt = Math.floor(new Date(time).getTime() / 1000);
  const recipient = personal ? user : to;
  function next(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    void run(async () => {
      makePayload(letter);
      if (step === 1) {
        let address;
        try {
          address = getAddress(recipient);
        } catch {}
        if (!address || address === ZeroAddress) throw Error('올바른 수신 지갑 주소를 입력해 주세요.');
        setTo(address);
      }
      const intended = shortDemo ? epoch() + 30 : unlockAt;
      if (step >= 2) checkTime(intended, epoch(), live);
      if (step < 3) {
        setStep(step + 1);
        return;
      }
      if (!live) {
        checkPassword(pass);
        if (pass !== repeat) throw Error('두 비밀번호가 일치하지 않아요.');
      }
      await send(letter, recipient, intended, pass);
    });
  }
  return (
    <form onSubmit={next} autoComplete="off">
      <span className="eyebrow">새 캡슐　{step + 1} / 4</span>
      <h2 id="dialog-title">{titles[step]}</h2>
      <div className="steps" aria-hidden>
        {titles.map((t, n) => (
          <i key={t} className={n <= step ? 'active' : ''} />
        ))}
      </div>
      <fieldset disabled={busy}>
        {step === 0 && (
          <>
            <label>
              제목
              <input
                placeholder="편지 제목"
                maxLength={60}
                value={letter.title}
                onChange={(e) => {
                  dirty();
                  setLetter({ ...letter, title: e.target.value });
                }}
              />
            </label>
            <label>
              편지<span className="counter">{letter.body.length.toLocaleString()} / 4,000</span>
              <textarea
                placeholder="편지 내용을 적어 주세요"
                rows={5}
                maxLength={4000}
                value={letter.body}
                onChange={(e) => {
                  dirty();
                  setLetter({ ...letter, body: e.target.value });
                }}
              />
            </label>
            {letter.image ? (
              <div className="file-row">
                <img className="preview" alt="첨부 사진" src={letter.image} />
                <button type="button" onClick={() => setLetter({ ...letter, image: undefined })}>
                  <Trash2 size={16} />
                  사진 삭제
                </button>
              </div>
            ) : (
              <label className="attach">
                <ImagePlus size={19} />
                사진 한 장 첨부 <small>JPG, PNG, WebP · 1 MB 이하</small>
                <input
                  type="file"
                  aria-label="사진 첨부"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f)
                      void run(async () => {
                        const image = await photo(f);
                        dirty();
                        setLetter((l) => ({ ...l, image }));
                      });
                  }}
                />
              </label>
            )}
            <p className="hint">
              {live
                ? '테스트 편지만 사용하세요. 봉인 시 키는 서버와 Lit을 거칩니다.'
                : '편지는 이 브라우저에만 저장돼요. 마지막 단계에서 비밀번호를 정합니다.'}
            </p>
          </>
        )}
        {step === 1 && (
          <>
            <div className="choices">
              <button
                type="button"
                aria-pressed={personal}
                onClick={() => {
                  clear();
                  setPersonal(true);
                }}
              >
                <UserRound size={17} />
                나에게 보내기
              </button>
              <button
                type="button"
                aria-pressed={!personal}
                onClick={() => {
                  clear();
                  setPersonal(false);
                  if (to === user) setTo('');
                }}
              >
                <Wallet size={17} />
                다른 지갑
              </button>
            </div>
            {personal ? (
              <div className="summary">
                <small>{live ? '연결된 지갑' : '내 체험 지갑'}</small>
                <p className="address">{user}</p>
              </div>
            ) : (
              <label>
                수신 지갑 주소
                <input
                  placeholder="0x…"
                  maxLength={42}
                  value={to}
                  spellCheck={false}
                  onChange={(e) => setTo(e.target.value.trim())}
                />
              </label>
            )}
            <p className="hint">
              {live
                ? '허용 목록에 등록된 수신 지갑만 열 수 있어요. 봉인 후 주소를 바꿀 수 없습니다.'
                : personal
                  ? '정한 시각이 지나면 비밀번호로 편지를 열 수 있어요.'
                  : '체험 모드에서는 전송을 시뮬레이션해요. 외부 지갑에 전달되지 않으며 내 보관함에서도 열 수 없어요.'}
            </p>
          </>
        )}
        {step === 2 && (
          <>
            <label>
              개봉할 날짜와 시간
              <input
                type="datetime-local"
                step="1"
                value={time}
                onChange={(e) => {
                  setShortDemo(false);
                  setTime(e.target.value);
                }}
              />
            </label>
            <div className="choices">
              {(live ? [600, 86400, 604800] : [30, 600, 86400, 604800]).map((v, i) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    clear();
                    setShortDemo(v === 30);
                    setTime(dateInput(epoch() + v));
                  }}
                >
                  {(live ? ['10분', '하루', '일주일'] : ['30초', '10분', '하루', '일주일'])[i]} 뒤
                </button>
              ))}
            </div>
            <p className="hint">
              {live
                ? '거래 처리 시간을 고려해 최신 블록보다 최소 2분 뒤로 설정해 주세요.'
                : '기기 시각을 기준으로 개봉해요. 체험용 시간 잠금은 기기 시계의 영향을 받아요.'}
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <div className="summary">
              <h3>{letter.title}</h3>
              <p className="paper">{letter.body}</p>
              {letter.image && <img className="preview" src={letter.image} alt="첨부 사진" />}
              <div className="line">
                <Wallet size={15} />
                <span className="address">{recipient === user ? '나에게 보내기' : recipient}</span>
              </div>
              <div className="line">
                <CalendarDays size={15} />
                {shortDemo ? '봉인한 순간부터 30초 뒤' : day(unlockAt)}
              </div>
            </div>
            {!live ? (
              <>
                <label>
                  <KeyRound size={15} /> 캡슐 비밀번호
                  <input
                    type="password"
                    autoComplete="new-password"
                    maxLength={128}
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="12자 이상, 다른 곳에 쓰지 않는 비밀번호"
                  />
                </label>
                <label>
                  비밀번호 확인
                  <input
                    type="password"
                    autoComplete="new-password"
                    maxLength={128}
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                    placeholder="한 번 더 입력해 주세요"
                  />
                </label>
                <p className="hint">
                  {recipient !== user ? '다른 지갑으로 보낸 체험 캡슐은 열 수 없어요. ' : ''}비밀번호를
                  잊거나 브라우저 데이터를 지우면 복구할 수 없어요.
                </p>
              </>
            ) : (
              <p className="hint">
                주소, 개봉 시각과 거래 기록은 공개돼요. 암호문은 공개 IPFS에 남으며 거래를 취소해도
                업로드가 남을 수 있어요.
              </p>
            )}
          </>
        )}
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              clear();
              step ? setStep(step - 1) : close();
            }}
          >
            {step ? '이전' : '취소'}
          </button>
          <button className="primary" type="submit">
            {step === 3 ? (
              <>
                <LockKeyhole size={17} />
                봉인하기
              </>
            ) : (
              <>
                다음 <ArrowRight size={17} />
              </>
            )}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
