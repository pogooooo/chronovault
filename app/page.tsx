'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ChevronDown,
  CircleHelp,
  LayoutGrid,
  List,
  LockKeyhole,
  LockKeyholeOpen,
  MailOpen,
  RefreshCw,
  Send,
  ShieldCheck,
  Wallet,
  X,
  ShieldAlert,
  BookOpen,
  ArrowRight,
  ChevronRight,
  PenLine,
  HardDrive,
  KeyRound,
} from 'lucide-react';
import Attachments from './Attachments';
import { mayRead, contractAddress, epoch, shorten, type Item, type Letter } from '../lib/shared';
import {
  connect,
  wallet,
  inbox,
  send,
  receive,
  balance,
  requestReminder,
  type Session,
} from '../lib/client';
import { localItems, localReceive, localSend, me, resetDemo } from '../lib/demo';
import { Brand, Stamp, Postmark } from './Art';
import Compose, { day } from './Compose';
const Orb = dynamic(() => import('./Orb'), { ssr: false });

const tabs = ['전체', '개봉 가능', '봉인 중', '개봉 완료', '보낸 캡슐'];
const badges = ['확인 필요', '개봉 가능', '봉인 중', '개봉 완료', '보냄'];
const symbols = [ShieldAlert, LockKeyholeOpen, LockKeyhole, MailOpen, Send];
const shortDate = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const initialTime = (n: number) => shortDate.format(n * 1000).replace(/\.$/, '');
function delay(s: number) {
  if (s <= 0) return '개봉 가능';
  return (
    (s >= 86400 ? Math.floor(s / 86400) + '일 ' : '') +
    [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':') +
    ' 남음'
  );
}
function message(e: unknown) {
  if (e instanceof DOMException && e.name === 'QuotaExceededError')
    return '브라우저 저장 공간이 부족해요. 첨부 크기를 줄여 주세요.';
  if (e instanceof DOMException && e.name === 'SecurityError')
    return '이 브라우저는 로컬 저장이 차단되어 있어요.';
  if (e instanceof Error && /[가-힣]/.test(e.message) && e.message.length < 120) return e.message;
  if ((e as { code?: string })?.code === 'ACTION_REJECTED') return '지갑에서 요청을 취소했어요.';
  return '작업을 완료하지 못했어요. 저장 공간이나 연결 상태를 확인해 주세요.';
}
type View = 'new' | 'detail' | 'settings' | 'guide' | 'reset' | '';
const titleOf = (i: Item) => i.label || '비공개 편지 · ' + i.id.slice(-5).toUpperCase();
function stateOf(i: Item, user: string, now: number) {
  return i.damaged ? 0 : !mayRead(i, user) ? 4 : i.unlockAt > now ? 2 : i.openedAt ? 3 : 1;
}
function stampOf(i: Item) {
  return i.art ?? parseInt(i.id.slice(-2), 16) % 4;
}
function Card({
  item: i,
  now,
  user,
  selected,
  open,
}: {
  item: Item;
  now: number;
  user: string;
  selected?: boolean;
  open: () => void;
}) {
  const state = stateOf(i, user, now);
  const Icon = symbols[state];
  return (
    <button
      className={'card st' + state}
      aria-pressed={selected}
      aria-haspopup={selected === undefined ? 'dialog' : undefined}
      onClick={open}
    >
      <Stamp index={stampOf(i)} />
      <span className="caption">
        <strong>{titleOf(i)}</strong>
        <span>
          {i.damaged
            ? '캡슐을 불러오지 못했습니다'
            : state === 2
              ? delay(i.unlockAt - now)
              : initialTime(i.openedAt || i.unlockAt)}
        </span>
      </span>
      <span className="badge">
        <Icon size={15} strokeWidth={1.7} />
        {state === 4 && i.openedAt ? '수신자 개봉' : badges[state]}
      </span>
      <ChevronRight className="card-arrow" size={16} aria-hidden />
    </button>
  );
}
function Details({ item, user }: { item: Item; user: string }) {
  return (
    <dl className="details">
      <div>
        <dt>보낸 지갑</dt>
        <dd title={item.author}>{item.author === user ? '나' : shorten(item.author)}</dd>
      </div>
      {item.shared?.length ? (
        <div>
          <dt>공동 열람</dt>
          <dd>
            <details>
              <summary>작성자와 지갑 {item.shared.length}곳</summary>
              {item.shared.map((a) => (
                <p className="address" key={a}>
                  {a}
                  {a === user ? ' (나)' : ''}
                </p>
              ))}
            </details>
          </dd>
        </div>
      ) : (
        item.recipient !== user && (
          <div>
            <dt>받는 지갑</dt>
            <dd title={item.recipient}>{shorten(item.recipient)}</dd>
          </div>
        )
      )}
      <div>
        <dt>개봉 시각</dt>
        <dd>{day(item.unlockAt)}</dd>
      </div>
    </dl>
  );
}
export default function Vault() {
  const [session, setSession] = useState<Session>();
  const [funds, setFunds] = useState('');
  const [receipt, setReceipt] = useState<{ id: string; hash: string; unlockAt: number; mail: string }>();
  const [retry, setRetry] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState(0);
  const [list, setList] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 840px)');
    const sync = () => setNarrow(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const [view, setView] = useState<View>('');
  const [current, setCurrent] = useState<Item>();
  const [read, setRead] = useState<Letter>();
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const pending = useRef(false);
  const user = session?.user || me;
  const live = Boolean(session);
  const busy = Boolean(status);
  const filtered = items.filter((c) => !tab || stateOf(c, user, now) === tab);
  const selected = filtered.find((i) => i.id === selectedId) ?? filtered[0];
  const selectedState = selected ? stateOf(selected, user, now) : 0;
  function select(item: Item) {
    if (pending.current) return;
    setSelectedId(item.id);
    if (narrow) show('detail', item);
  }
  function viewSelected() {
    if (!selected || pending.current) return;
    show('detail', selected);
    if (selected.sample && selected.recipient === user && selected.unlockAt <= now) open(selected);
  }
  function shut() {
    setView('');
    setError('');
    setCurrent(undefined);
    setRead(undefined);
    setPass('');
    dirty.current = false;
  }
  function close() {
    if (pending.current) return;
    if (dirty.current && !confirm('작성 중인 편지를 지우고 닫을까요?')) return;
    shut();
  }
  function show(v: View, item?: Item) {
    if (pending.current) return;
    setNotice('');
    setError('');
    setCurrent(item);
    setView(v);
  }
  function reloadDemo() {
    try {
      setItems(localItems());
    } catch (e) {
      setError(message(e));
    }
  }
  async function refresh() {
    if (session) {
      const page = await inbox(session);
      setFunds(await balance(session));
      setItems(page.items);
      setRemaining(page.remaining);
    } else setItems(localItems());
    setNow(epoch());
  }
  useEffect(() => {
    setNow(epoch());
    reloadDemo();
    const timer = setInterval(() => setNow(epoch()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!session) {
      const sync = (e: StorageEvent) => {
        if (e.key === null || e.key.startsWith('chronovault-v2:')) {
          reloadDemo();
          if (view === 'detail') shut();
        }
      };
      window.addEventListener('storage', sync);
      return () => window.removeEventListener('storage', sync);
    }
    const w = wallet(),
      leave = () => location.reload();
    const changes = ['accountsChanged', 'chainChanged', 'disconnect'];
    changes.forEach((n) => w?.on?.(n, leave));
    return () => changes.forEach((n) => w?.removeListener?.(n, leave));
  }, [session, view]);
  useEffect(() => {
    if (view) dialog.current?.showModal();
    else dialog.current?.close();
  }, [view]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4700);
    return () => clearTimeout(timer);
  }, [notice]);
  async function run(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setError('');
    setNotice('');
    setStatus('확인 중…');
    try {
      await work();
    } catch (e) {
      setError(message(e));
    } finally {
      pending.current = false;
      setStatus('');
    }
  }
  async function seal(
    letter: Letter,
    to: string,
    time: number,
    password: string,
    guests?: string[],
    email?: string,
  ) {
    if (session) {
      const result = await send(session, letter, to, time, setStatus, guests);
      setReceipt({ ...result, unlockAt: time, mail: email ? '서명 대기' : '' });
      setRetry('');
      if (email) {
        setStatus('봉인 완료 · 알림 예약 서명을 확인하세요.');
        try {
          await requestReminder(session, result.id, time, email);
          setReceipt({ ...result, unlockAt: time, mail: '예약 완료' });
        } catch {
          setReceipt({ ...result, unlockAt: time, mail: '예약 실패' });
        }
      }
    } else {
      setStatus('편지를 암호화하고 있어요…');
      await localSend(letter, to, time, password, guests);
    }
    shut();
    setTab(0);
    setSelectedId('');
    setNotice('캡슐을 봉인했어요.');
    await refresh();
  }
  function open(i: Item) {
    void run(async () => {
      setStatus('캡슐을 확인하고 있어요…');
      const letter = session ? await receive(session, i, setStatus) : await localReceive(i.id, pass);
      setPass('');
      setRead(letter);
      if (session) {
        const opened = await session.vault.openedBy(i.id, session.user);
        setFunds(await balance(session));
        setItems((old) => old.map((c) => (c.id === i.id ? { ...c, openedAt: Number(opened) } : c)));
      } else await refresh();
    });
  }
  const info = live
    ? 'Sepolia 테스트넷에서 지갑 주소와 개봉 시각은 공개돼요. 암호화 키는 서버와 Lit을 거칩니다.'
    : '이 브라우저에만 저장하며 기기 시각을 따릅니다. 민감한 정보는 담지 마세요.';
  const feedback = (
    <>
      {busy && (
        <p role="status" className="feedback">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="feedback">
          {error}
        </p>
      )}
    </>
  );
  return (
    <>
      <header>
        <div className="wrap top">
          <Brand />
          <div className="tools">
            <button className="help" aria-label="사용 안내" onClick={() => show('guide')}>
              <CircleHelp size={18} />
              <span>사용 안내</span>
            </button>
            <button className="mode" onClick={() => show('settings')}>
              <Wallet size={17} />
              {live ? shorten(user) : '체험 모드'}
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="vault" aria-labelledby="vault-name">
          <div className="bar">
            <h1 id="vault-name">
              나의 보관함 <span>{items.length + remaining}</span>
            </h1>
            <button className="primary add" onClick={() => show('new')}>
              <PenLine size={17} strokeWidth={1.8} />새 캡슐 만들기
            </button>
          </div>
          <div className="filters">
            <nav aria-label="캡슐 필터">
              {tabs.map((label, i) => (
                <button
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => {
                    setTab(i);
                    setSelectedId('');
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="controls">
              <button
                className={busy && !view ? 'refresh spinning' : 'refresh'}
                title="보관함 새로고침"
                aria-label="보관함 새로고침"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await refresh();
                    setNotice('보관함을 새로 고쳤어요.');
                  })
                }
              >
                <RefreshCw size={17} />
              </button>
              <div className="toggle">
                <button aria-label="격자로 보기" aria-pressed={!list} onClick={() => setList(false)}>
                  <LayoutGrid size={17} />
                </button>
                <button aria-label="목록으로 보기" aria-pressed={list} onClick={() => setList(true)}>
                  <List size={19} />
                </button>
              </div>
            </div>
          </div>

          {notice && (
            <div className="toast" role="status">
              <ShieldCheck size={18} />
              {notice}
            </div>
          )}
          {session && (
            <div className="funds">
              <span>Sepolia · {funds} ETH</span>
              <a
                target="_blank"
                href="https://ethereum.org/en/developers/docs/networks/#sepolia"
                rel="noreferrer"
              >
                테스트 ETH 받기 ↗
              </a>
            </div>
          )}
          {session && receipt && (
            <div className="receipt" role="status">
              <div className="funds">
                <a
                  href={'https://sepolia.etherscan.io/tx/' + receipt.hash}
                  target="_blank"
                  rel="noreferrer"
                >
                  봉인 거래 확인 ↗
                </a>
                {receipt.mail && <span>이메일 알림 {receipt.mail}</span>}
                <button
                  aria-label="거래 확인 닫기"
                  disabled={busy}
                  onClick={() => {
                    setReceipt(undefined);
                    setRetry('');
                  }}
                >
                  <X size={16} />
                </button>
              </div>
              {receipt.mail === '예약 실패' && now < receipt.unlockAt && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      await requestReminder(session, receipt.id, receipt.unlockAt, retry);
                      setReceipt({ ...receipt, mail: '예약 완료' });
                      setRetry('');
                    });
                  }}
                >
                  <p>
                    편지는 이미 봉인되었습니다. 등록 주소와 서버 설정을 확인한 뒤 알림만 다시 예약하세요.
                  </p>
                  <div className="guest-input">
                    <input
                      aria-label="알림 이메일 다시 입력"
                      type="email"
                      maxLength={254}
                      required
                      value={retry}
                      onChange={(e) => setRetry(e.target.value)}
                      placeholder="등록한 이메일 주소"
                    />
                    <button className="secondary" type="submit" disabled={busy}>
                      재시도
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
          {!view && feedback}
          <div className={'collection' + (list ? ' as-list' : '')}>
            {filtered.map((item) => (
              <Card
                key={item.id}
                item={item}
                now={now}
                user={user}
                selected={narrow ? undefined : selected?.id === item.id}
                open={() => select(item)}
              />
            ))}
          </div>
          {session && remaining > 0 && (
            <button
              disabled={busy}
              className="secondary wide more"
              onClick={() =>
                run(async () => {
                  const page = await inbox(session, remaining);
                  setItems((old) => [...old, ...page.items]);
                  setRemaining(page.remaining);
                })
              }
            >
              이전 캡슐 더 보기 · {remaining}개 남음
            </button>
          )}
          {now > 0 && !filtered.length && remaining === 0 && (
            <div className="empty">
              <MailOpen size={25} />
              <p>여기에 해당하는 캡슐이 없어요.</p>
              <button onClick={() => (tab ? setTab(0) : show('new'))}>
                {tab ? '전체 보기' : '새 캡슐 만들기'}
              </button>
            </div>
          )}
          <footer>
            <ShieldCheck size={16} />
            <span>{info}</span>
          </footer>
        </section>
        {selected && !narrow && (
          <aside className="docket" aria-label="선택한 캡슐">
            <div className="reference">
              <span>{selected.sample ? '예시 편지' : '보관 번호'}</span>
              <code>
                {selected.sample
                  ? 'No. ' + String((selected.art ?? 0) + 1).padStart(3, '0')
                  : shorten(selected.id)}
              </code>
            </div>
            <div className="hero">
              {!selected.damaged && <Postmark date={selected.unlockAt} />}
              <Orb paused={!!view} variant={stampOf(selected)} />
            </div>
            <div className="perforation" aria-hidden />
            <div className="subject">
              <h2 aria-live="polite">{titleOf(selected)}</h2>
              {selectedState === 1 && <span className="available">개봉 가능</span>}
            </div>
            {selected.damaged ? (
              <p className="hint">손상되었거나 지원하지 않는 형식입니다.</p>
            ) : (
              <>
                <Details item={selected} user={user} />
                {selectedState === 4 ? (
                  <p className="sent-note">
                    {live
                      ? '지정된 수신 지갑만 열 수 있습니다.'
                      : '다른 지갑으로 보내는 예시입니다. 실제로 전송되지 않습니다.'}
                  </p>
                ) : (
                  <button
                    className="primary wide open-letter"
                    disabled={selectedState === 2 || busy}
                    onClick={viewSelected}
                  >
                    {selectedState === 2 ? (
                      <>
                        <LockKeyhole size={16} />
                        {delay(selected.unlockAt - now)}
                      </>
                    ) : (
                      <>
                        {selectedState === 3 ? '다시 읽기' : '캡슐 열기'} <ArrowRight size={18} />
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </aside>
        )}
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <button className="close" type="button" aria-label="닫기" onClick={close} disabled={busy}>
          <X size={21} />
        </button>
        {view === 'new' && (
          <Compose
            user={user}
            live={live}
            busy={busy}
            run={run}
            send={seal}
            close={close}
            clear={() => setError('')}
            dirty={() => {
              dirty.current = true;
            }}
          />
        )}
        {view === 'detail' && current && (
          <>
            <div className="eyebrow">{current.sample ? '예시 편지' : '비공개 편지'}</div>
            <Orb compact opened={!!read} variant={stampOf(current)} />
            <h2 id="dialog-title">{read?.title || titleOf(current)}</h2>
            {read ? (
              <div className="letter">
                <p className="paper">{read.body}</p>
                {read.image && <img src={read.image} alt="편지에 담긴 사진" />}
                <Attachments files={read.files} reading />
                <button className="secondary wide" onClick={close}>
                  보관함으로
                </button>
              </div>
            ) : current.damaged ? (
              <p>캡슐 데이터가 손상되었거나 지원하지 않는 형식이에요.</p>
            ) : (
              <>
                <Details item={current} user={user} />
                {!mayRead(current, user) ? (
                  <p>
                    {live
                      ? '지정된 수신 지갑만 열 수 있어요.'
                      : '다른 지갑으로 보내는 체험 캡슐이에요. 실제로 전송되지 않으며 여기서는 열 수 없어요.'}
                  </p>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (now >= current.unlockAt) open(current);
                    }}
                    autoComplete="off"
                  >
                    {!live && !current.sample && current.unlockAt <= now && (
                      <label>
                        캡슐 비밀번호
                        <input
                          type="password"
                          placeholder="봉인할 때 정한 비밀번호"
                          maxLength={128}
                          value={pass}
                          onChange={(e) => setPass(e.target.value)}
                          disabled={busy}
                        />
                      </label>
                    )}
                    <button
                      className="primary wide"
                      disabled={current.unlockAt > now || busy}
                      type="submit"
                    >
                      {current.unlockAt > now ? (
                        <>
                          <LockKeyhole size={17} />
                          {delay(current.unlockAt - now)}
                        </>
                      ) : (
                        <>
                          <MailOpen size={18} />
                          {current.openedAt ? '다시 읽기' : '캡슐 열기'}
                        </>
                      )}
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
        {view === 'settings' && (
          <>
            <h2 id="dialog-title">보관함 선택</h2>
            <div className="summary">
              <h3>{live ? 'Sepolia 테스트넷' : '체험 모드'}</h3>
              <p>{info}</p>
              <p className="address">{user}</p>
            </div>
            {live ? (
              <button className="primary wide" onClick={() => location.reload()}>
                체험 모드로 돌아가기
              </button>
            ) : (
              <>
                <p>
                  {contractAddress
                    ? 'MetaMask에서 Sepolia 전환을 요청할 수 있어요. 등록된 테스트 지갑만 사용할 수 있어요.'
                    : '현재는 로컬 체험 모드예요. 실제 지갑을 연결하려면 Sepolia 계약 주소와 중계 서버 설정이 필요해요.'}
                </p>
                <button
                  className="primary wide"
                  disabled={!contractAddress || busy}
                  onClick={() =>
                    run(async () => {
                      const s = await connect();
                      const next = await inbox(s);
                      setFunds(await balance(s));
                      setSession(s);
                      setItems(next.items);
                      setRemaining(next.remaining);
                      setTab(0);
                      shut();
                    })
                  }
                >
                  <Wallet size={18} /> MetaMask 연결
                </button>
                <button disabled={busy} className="danger" onClick={() => show('reset')}>
                  체험 기록 초기화
                </button>
              </>
            )}
          </>
        )}
        {view === 'reset' && (
          <>
            <h2 id="dialog-title">체험 기록을 지울까요?</h2>
            <p>
              이 버전에서 직접 만든 캡슐과 개봉 기록이 모두 지워지고 예시 네 개만 남아요. 삭제 후에는
              복원할 수 없어요.
            </p>
            <div className="actions">
              <button className="secondary" onClick={() => show('settings')}>
                취소
              </button>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    await resetDemo();
                    await refresh();
                    setTab(0);
                    shut();
                    setNotice('체험 기록을 초기화했어요.');
                  })
                }
              >
                초기화
              </button>
            </div>
          </>
        )}
        {view === 'guide' && (
          <>
            <h2 id="dialog-title">타임캡슐 사용 안내</h2>
            <div className="guide">
              <h3>
                <BookOpen />
                편지와 파일 담기
              </h3>
              <p>
                새 캡슐을 만들고 제목과 편지 또는 파일을 담으세요. 제목도 함께 암호화되어 보관함에는 짧은
                식별자만 보여요.
              </p>
              <h3>
                <KeyRound />
                받는 사람과 날짜 정하기
              </h3>
              <p>
                {live
                  ? '받는 지갑만 열 수 있는 편지와 작성자도 함께 열 수 있는 편지 중 선택하세요. 알림을 원하면 서버에 등록한 이메일을 입력하고 봉인 뒤 추가 서명을 승인하세요.'
                  : '‘나에게 보내기’를 고르고 ‘30초 뒤’로 설정하면 금방 열어 볼 수 있어요. 캡슐마다 정한 비밀번호는 복구할 수 없어요.'}
              </p>
              <h3>
                <MailOpen />
                캡슐 열기
              </h3>
              <p>
                {live
                  ? '개봉 가능한 캡슐을 선택하고 최초 개봉 거래와 지갑 서명을 승인하세요.'
                  : '개봉 가능 탭에서 캡슐을 고르세요. 예시 ‘오늘의 나에게’는 비밀번호 없이 바로 열 수 있어요.'}
              </p>
              <div className="line hint">
                <HardDrive size={18} />
                {info}
              </div>
            </div>
            <button className="primary wide" onClick={close}>
              확인
            </button>
          </>
        )}
        {view && feedback}
      </dialog>
    </>
  );
}
