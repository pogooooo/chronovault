import { getAddress } from 'ethers';
import { isAbsolute, relative, resolve } from 'node:path';
import { contractAddress, digestText, epoch, isId } from './shared';

// Operators map consenting wallet owners to confirmed addresses. Neither the capsule
// nor the local queue contains an email address, title, body, or attachment.
export function mailbox(user: string) {
  const targets = JSON.parse(process.env.REMINDER_RECIPIENTS || '{}');
  const to = targets[getAddress(user).toLowerCase()];
  if (
    typeof to !== 'string' ||
    to.length > 254 ||
    !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(to)
  )
    throw Error('Unregistered address');
  return to;
}
function database() {
  const file = process.env.REMINDER_DB;
  if (!file || !isAbsolute(file) || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
    throw Error('Configure reminders');
  const withinPublic = relative(resolve('public'), resolve(file));
  if (!withinPublic || (!isAbsolute(withinPublic) && !withinPublic.startsWith('..')))
    throw Error('Choose a private reminder database path');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')!;
  const db = new DatabaseSync(file);
  db.exec(
    'PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS jobs (vault TEXT, id TEXT, wallet TEXT, target TEXT, due INTEGER, lease INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, done INTEGER DEFAULT 0, PRIMARY KEY(vault,id))',
  );
  return db;
}
export function enqueue(id: string, wallet: string, due: number, mailHash: string) {
  if (
    !isId(id) ||
    !Number.isSafeInteger(due) ||
    due <= epoch() ||
    digestText(mailbox(wallet).toLowerCase()) !== mailHash
  )
    throw Error('Reminder rejected');
  const db = database();
  try {
    db.prepare('INSERT OR IGNORE INTO jobs(vault,id,wallet,target,due) VALUES(?,?,?,?,?)').run(
      getAddress(contractAddress),
      id,
      wallet,
      mailHash,
      due,
    );
  } finally {
    db.close();
  }
  return { queued: true };
}
type Job = { id: string; wallet: string; target: string; due: number; attempts: number };
export async function deliverDue(
  isCurrent: (id: string, wallet: string, time: number) => Promise<boolean>,
) {
  const db = database();
  let sent = 0,
    failed = 0;
  try {
    const vault = getAddress(contractAddress);
    const jobs = db
      .prepare(
        'SELECT id,wallet,target,due,attempts FROM jobs WHERE vault=? AND done=0 AND due<=? AND lease<=? AND attempts<12 ORDER BY due LIMIT 25',
      )
      .all(vault, epoch(), epoch()) as Job[];
    for (const job of jobs) {
      const take = db
        .prepare(
          'UPDATE jobs SET lease=?,attempts=attempts+1 WHERE vault=? AND id=? AND done=0 AND lease<=? AND attempts<12',
        )
        .run(epoch() + 180, vault, job.id, epoch());
      if (!take.changes) continue;
      try {
        const to = mailbox(job.wallet);
        if (
          !isId(job.id) ||
          digestText(to.toLowerCase()) !== job.target ||
          !(await isCurrent(job.id, job.wallet, job.due))
        )
          throw Error('Inactive');
        const result = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(12000),
          headers: {
            Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'vault-' + vault + '-' + job.id,
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM,
            to: [to],
            subject: 'ChronoVault 캡슐의 개봉 시각이 되었습니다',
            text: '예약한 타임캡슐의 개봉 시각이 되었습니다. ChronoVault 보관함에서 확인해 주세요. 비밀번호나 지갑 키를 이메일로 보내지 마세요.',
          }),
        });
        if (!result.ok || !(await result.json())?.id) throw Error('Delivery failed');
        db.prepare('UPDATE jobs SET done=1 WHERE vault=? AND id=?').run(vault, job.id);
        sent++;
      } catch {
        db.prepare('UPDATE jobs SET lease=? WHERE vault=? AND id=?').run(
          epoch() + Math.min(3600, 60 * 2 ** job.attempts),
          vault,
          job.id,
        );
        failed++;
      }
    }
    return { sent, failed };
  } finally {
    db.close();
  }
}
