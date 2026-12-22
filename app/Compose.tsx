import { useState, type FormEvent } from 'react';
import {
  CalendarDays,
  ArrowRight,
  Paperclip,
  Users,
  KeyRound,
  LockKeyhole,
  X,
  UserRound,
  Wallet,
} from 'lucide-react';
import { getAddress, ZeroAddress } from 'ethers';
import { epoch, checkTime, type Letter, makePayload, members, shorten } from '../lib/shared';
import { checkPassword } from '../lib/box';
import { prepareFile, fileTypes, validateLimits, size } from '../lib/attachments';
import Attachments from './Attachments';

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

type Props = {
  user: string;
  live: boolean;
  busy: boolean;
  run: (work: () => Promise<void>) => Promise<void>;
  send: (
    letter: Letter,
    to: string,
    time: number,
    pass: string,
    guests?: string[],
    email?: string,
  ) => Promise<void>;
  close: () => void;
  clear: () => void;
  dirty: () => void;
};
const titles = ['편지와 첨부 파일', '받는 사람', '개봉 시각', '봉인 전 확인'];
export default function Compose({ user, live, busy, run, send, close, clear, dirty }: Props) {
  const [step, setStep] = useState(0);
  const [letter, setLetter] = useState<Letter>({ title: '', body: '' });
  const [to, setTo] = useState(user);
  const [personal, setPersonal] = useState(true);
  const [group, setGroup] = useState(false);
  const [guests, setGuests] = useState<string[]>([]);
  const [entry, setEntry] = useState('');
  const [email, setEmail] = useState('');
  const [drag, setDrag] = useState(false);
  const [time, setTime] = useState(() => dateInput(epoch() + 86400));
  const [shortDemo, setShortDemo] = useState(false);
  const [pass, setPass] = useState(''),
    [repeat, setRepeat] = useState('');
  const unlockAt = Math.floor(new Date(time).getTime() / 1000);
  const recipient = personal || group ? user : to;
  function addGuest() {
    clear();
    void run(async () => {
      const list = members(user, [...guests, entry.trim()]);
      setGuests(list);
      setEntry('');
      dirty();
    });
  }
  function attach(files: File[]) {
    if (!files.length || busy) return;
    void run(async () => {
      const next = [...(letter.files ?? [])];
      validateLimits([...next.map((f) => size(f.data)), ...files.map((f) => f.size)]);
      for (const file of files) next.push(await prepareFile(file));
      validateLimits(next.map((f) => size(f.data)));
      dirty();
      setLetter((l) => ({ ...l, files: next }));
    });
  }
  function next(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    void run(async () => {
      makePayload(letter);
      if (step === 1) {
        if (group) {
          const list = members(user, entry.trim() ? [...guests, entry.trim()] : guests);
          setGuests(list);
          setEntry('');
        }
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
      await send(
        letter,
        recipient,
        intended,
        pass,
        group ? guests : undefined,
        live ? email.trim() : undefined,
      );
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
            <Attachments
              files={letter.files}
              remove={(index) => {
                clear();
                setLetter((l) => ({ ...l, files: l.files?.filter((_, i) => i !== index) }));
              }}
            />
            <label
              className={'attach' + (drag ? ' dragging' : '')}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                attach(Array.from(e.dataTransfer.files));
              }}
            >
              <Paperclip size={17} /> 파일 첨부 <small>사진 · 영상 · 오디오 · PDF</small>
              <input
                type="file"
                multiple
                aria-label="파일 첨부"
                accept={Object.keys(fileTypes).join(',')}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  attach(files);
                }}
              />
            </label>
            <p className="file-hint">파일당 10 MB · 최대 8개 · 합계 20 MB</p>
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
                aria-pressed={personal && !group}
                onClick={() => {
                  clear();
                  setGroup(false);
                  setPersonal(true);
                }}
              >
                <UserRound size={17} />
                나에게 보내기
              </button>
              <button
                type="button"
                aria-pressed={!personal && !group}
                onClick={() => {
                  clear();
                  setGroup(false);
                  setPersonal(false);
                  if (to === user) setTo('');
                }}
              >
                <Wallet size={17} />
                다른 지갑
              </button>
              <button
                type="button"
                aria-pressed={group}
                onClick={() => {
                  clear();
                  setGroup(true);
                }}
              >
                <Users size={16} />
                함께 열기
              </button>
            </div>
            {group ? (
              <div className="guests">
                <label htmlFor="guest">
                  함께 열 지갑 <span className="counter">{guests.length} / 10</span>
                </label>
                <div className="guest-input">
                  <input
                    id="guest"
                    placeholder="0x…"
                    spellCheck={false}
                    value={entry}
                    maxLength={42}
                    onChange={(e) => setEntry(e.target.value.trim())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addGuest();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="secondary"
                    onClick={addGuest}
                    disabled={!entry.trim()}
                  >
                    추가
                  </button>
                </div>
                <div className="reader">
                  <span>나 · 작성자</span>
                  <code>{shorten(user)}</code>
                </div>
                {guests.map((a, i) => (
                  <div key={a} className="reader">
                    <span>공유 {i + 1}</span>
                    <code title={a}>{shorten(a)}</code>
                    <button
                      type="button"
                      aria-label={'공유 ' + (i + 1) + ' 삭제'}
                      onClick={() => {
                        clear();
                        setGuests(guests.filter((g) => g !== a));
                      }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : personal ? (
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
              {group
                ? live
                  ? '작성자와 등록한 지갑이 각자 열 수 있어요. 등록한 주소는 체인에 공개되며 봉인 후 바꿀 수 없어요.'
                  : '작성자는 비밀번호로 열 수 있어요. 체험 모드에서는 다른 지갑으로 전송되지 않아요.'
                : live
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
            <div className="choices times">
              {(
                [
                  [30, '30초'],
                  [300, '5분'],
                  [600, '10분'],
                  [3600, '1시간'],
                  [86400, '하루'],
                  [604800, '일주일'],
                  [2592000, '30일'],
                  [31536000, '1년'],
                ] as const
              ).map(([v, label]) =>
                live && v === 30 ? null : (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      clear();
                      setShortDemo(v === 30);
                      setTime(dateInput(epoch() + v));
                    }}
                  >
                    {label} 뒤
                  </button>
                ),
              )}
            </div>
            {live && (
              <label>
                개봉 시각 알림 이메일 <span className="counter">선택</span>
                <input
                  type="email"
                  maxLength={254}
                  value={email}
                  placeholder="등록한 이메일 주소"
                  onChange={(e) => setEmail(e.target.value)}
                />
                <span className="hint">
                  서버에 등록한 작성자 주소만 사용할 수 있어요. 봉인 후 지갑 서명으로 알림을 예약합니다.
                </span>
              </label>
            )}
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
              <Attachments files={letter.files} />
              <div className="line">
                <Wallet size={15} />
                <span className="address">
                  {group
                    ? '나와 지갑 ' + guests.length + '곳이 함께 열기'
                    : recipient === user
                      ? '나에게 보내기'
                      : recipient}
                </span>
              </div>
              {group &&
                guests.map((g) => (
                  <p className="address" key={g}>
                    {g}
                  </p>
                ))}
              {live && email.trim() && <p className="hint">알림 받을 주소　{email.trim()}</p>}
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
