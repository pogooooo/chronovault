import { deliverDue } from '../lib/reminders';
import { checkAuthor } from '../lib/server';

async function run() {
  const once = process.argv.includes('--once');
  do {
    try {
      const stats = await deliverDue((id, wallet, time) => checkAuthor(id, wallet, time, true));
      if (once || stats.sent || stats.failed) console.log(stats);
      if (once && stats.failed) process.exitCode = 1;
    } catch {
      console.error('알림 처리 실패. 환경 설정과 데이터베이스를 확인해 주세요.');
      if (once) process.exitCode = 1;
    }
    if (!once) await new Promise((resolve) => setTimeout(resolve, 60000));
  } while (!once);
}
void run();
