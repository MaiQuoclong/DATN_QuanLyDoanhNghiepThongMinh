// Hook PreToolUse: giới hạn quyền của sub-agent reviewer và qa-tester.
// Exit code 2 = chặn lệnh, nội dung stderr được gửi lại cho agent.
const path = require('path');

let duLieuVao = '';
process.stdin.on('data', (manh) => (duLieuVao += manh));
process.stdin.on('end', () => {
  let suKien;
  try {
    suKien = JSON.parse(duLieuVao);
  } catch {
    process.exit(0);
  }

  const tenAgent = suKien.agent_type;
  const tenCongCu = suKien.tool_name;
  const thamSo = suKien.tool_input || {};

  // Phiên chính (không phải sub-agent) không bị giới hạn bởi hook này
  if (!tenAgent) process.exit(0);

  const chan = (lyDo) => {
    process.stderr.write(lyDo);
    process.exit(2);
  };

  if (tenAgent === 'reviewer') {
    if (tenCongCu === 'Write' || tenCongCu === 'Edit' || tenCongCu === 'NotebookEdit') {
      chan('reviewer chỉ được đọc, không được sửa file.');
    }
    if (tenCongCu === 'Bash') {
      const lenh = (thamSo.command || '').trim();
      const hopLe = /^git (diff|log|status|show)\b[^;&|>]*$/.test(lenh);
      if (!hopLe) chan('reviewer chỉ được chạy git diff/log/status/show.');
    }
  }

  if (tenAgent === 'qa-tester') {
    if (tenCongCu === 'NotebookEdit') {
      chan('qa-tester không được sửa notebook.');
    }
    if (tenCongCu === 'Write' || tenCongCu === 'Edit') {
      // Tính theo gốc dự án (không theo cwd của phiên) để đúng cả khi phiên đứng trong thư mục con
      const duongDan = path
        .relative(process.env.CLAUDE_PROJECT_DIR || suKien.cwd || process.cwd(), thamSo.file_path || '')
        .split(path.sep)
        .join('/');
      const hopLe =
        /^(backend|ai-service)\/tests\//.test(duongDan) ||
        /^frontend\/src\/.*\.test\.[jt]sx?$/.test(duongDan) ||
        // Kịch bản kiểm thử (đánh dấu DAT/LOI, ghi kịch bản mới) và spec Playwright E2E giao diện
        /^docs\/kich-ban-kiem-thu\/[\w-]+\.md$/.test(duongDan) ||
        /^frontend\/e2e\/[\w./-]+\.spec\.[jt]s$/.test(duongDan) ||
        duongDan === 'docs/progress.md';
      if (!hopLe) {
        chan(`qa-tester chỉ được ghi file test, docs/kich-ban-kiem-thu/*.md, frontend/e2e/*.spec và docs/progress.md, bị chặn: ${duongDan}. Nếu phát hiện lỗi nghiệp vụ, hãy báo lại thay vì tự sửa.`);
      }
    }
    if (tenCongCu === 'Bash') {
      const lenh = (thamSo.command || '').trim();
      // Chặn nối lệnh/chuyển hướng (; & | > ` $() để không lách qua lệnh test
      const coNoiLenh = /[;&|>`]|\$\(/.test(lenh);
      // cwd của sub-agent luôn là gốc repo (không có package.json) nên cho phép chỉ định thư mục bằng --prefix,
      // giới hạn đúng backend/frontend và đúng các script test, lint, dựng lại DB (không cho script tùy ý)
      const lenhNpmPrefix =
        /^npm --prefix ("?)([a-zA-Z]:)?[\w./\\-]*?(backend|frontend)[\\/]?\1 (test|run (test|lint|khoiTaoCsdl))$/;
      // ruff chỉ kiểm tra (không cho --fix / --unsafe-fixes vì sẽ tự sửa code nguồn)
      const lenhRuff = /^(ruff check|python -m ruff check)( [\w./\\-]+)*$/;
      const hopLe =
        !coNoiLenh &&
        !/--fix|--unsafe-fixes/.test(lenh) &&
        (/^(npm test|npm run test|npx jest|pytest|python -m pytest|git (diff|status))\b/.test(lenh) ||
          /^npx playwright test\b/.test(lenh) ||
          lenhRuff.test(lenh) ||
          (lenhNpmPrefix.test(lenh) && !lenh.includes('..')));
      if (!hopLe) {
        chan(
          'qa-tester chỉ được chạy lệnh test (npm test, npx jest, pytest, npx playwright test), ruff check (không --fix) hoặc ' +
            'npm --prefix <backend|frontend> test | run lint | run khoiTaoCsdl.',
        );
      }
    }
  }

  process.exit(0);
});
