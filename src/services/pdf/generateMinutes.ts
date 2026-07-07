import type { TDocumentDefinitions, Content } from 'pdfmake/interfaces';
import type { Meeting, Member } from '../../types';
import { formatDateTime } from '../../lib/utils';
import { asText } from '../../lib/summaryNormalize';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import companyLogoUrl from '../../img/logo-binh-my-moi-2025-1.png';

const ROBOTO_FONTS = {
  Roboto: {
    normal: 'Roboto-Regular.ttf',
    bold: 'Roboto-Medium.ttf',
    italics: 'Roboto-Italic.ttf',
    bolditalics: 'Roboto-MediumItalic.ttf',
  },
} as const;

function extractVfs(pdfFontsMod: unknown): Record<string, string> {
  const mod = pdfFontsMod as {
    default?: Record<string, string> & { pdfMake?: { vfs?: Record<string, string> }; vfs?: Record<string, string> };
    pdfMake?: { vfs?: Record<string, string> };
    vfs?: Record<string, string>;
  };
  const candidate =
    mod.default?.pdfMake?.vfs ??
    mod.default?.vfs ??
    mod.default ??
    mod.pdfMake?.vfs ??
    mod.vfs;
  if (candidate && typeof candidate === 'object' && 'Roboto-Regular.ttf' in candidate) {
    return candidate as Record<string, string>;
  }
  throw new Error('Không nạp được font PDF (vfs_fonts).');
}

// Nạp pdfmake động để không phình bundle khởi tạo. Font Unicode (Roboto) đi
// kèm pdfmake có đầy đủ dấu tiếng Việt.
let pdfMakePromise: Promise<any> | null = null;
async function getPdfMake(): Promise<any> {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      const [pdfMakeMod, pdfFontsMod] = await Promise.all([
        import('pdfmake/build/pdfmake'),
        import('pdfmake/build/vfs_fonts'),
      ]);
      const pdfMake = (pdfMakeMod as any).default ?? pdfMakeMod;
      const vfs = extractVfs(pdfFontsMod);

      pdfMake.addVirtualFileSystem?.(vfs);
      pdfMake.vfs = vfs;
      pdfMake.addFonts?.(ROBOTO_FONTS);
      pdfMake.fonts = { ...(pdfMake.fonts ?? {}), ...ROBOTO_FONTS };

      return pdfMake;
    })();
  }
  return pdfMakePromise;
}

let logoDataUrlPromise: Promise<string> | null = null;
async function getCompanyLogoDataUrl(): Promise<string> {
  if (!logoDataUrlPromise) {
    logoDataUrlPromise = fetch(companyLogoUrl)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          }),
      );
  }
  return logoDataUrlPromise;
}

function resolveAttendeeMembers(meeting: Meeting, members: Member[]): Member[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return meeting.attendees
    .map((a) => byId.get(a.memberId))
    .filter((m): m is Member => Boolean(m));
}

function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function isSecretaryMember(m: Member): boolean {
  const hay = normalizeSearch(`${m.role ?? ''} ${m.title ?? ''}`);
  return hay.includes('thu ky');
}

function isBoardLeaderMember(m: Member): boolean {
  const hay = normalizeSearch(`${m.role ?? ''} ${m.title ?? ''} ${m.department ?? ''}`);
  return (
    hay.includes('giam doc') ||
    hay.includes('ban giam') ||
    hay.includes('bgd') ||
    hay.includes('chu tich') ||
    hay.includes('tong giam doc')
  );
}

/** Tên — chức vụ (không lặp phòng ban vì đã gom theo nhóm). */
function formatAttendeeShort(m: Member): string {
  const parts = [formatMemberDisplayName(m)];
  if (m.title) parts.push(m.title);
  else if (m.role) parts.push(m.role);
  return parts.join(' — ');
}

/**
 * Thành phần tham dự PDF: Ban Giám đốc & Thư ký trước, sau đó gom theo phòng ban.
 */
function buildAttendeesPdfContent(meeting: Meeting, members: Member[]): Content {
  const attendeeMembers = resolveAttendeeMembers(meeting, members);
  if (!attendeeMembers.length) {
    return { text: '(Không có)', italics: true, color: '#888', margin: [0, 1, 0, 4] };
  }

  const leaders: Member[] = [];
  const secretaries: Member[] = [];
  const rest: Member[] = [];

  for (const m of attendeeMembers) {
    if (isSecretaryMember(m)) secretaries.push(m);
    else if (isBoardLeaderMember(m)) leaders.push(m);
    else rest.push(m);
  }

  const blocks: Content[] = [];

  const pushGroup = (label: string, list: Member[]) => {
    if (!list.length) return;
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    blocks.push({
      text: [{ text: `${label}: `, bold: true }, sorted.map(formatAttendeeShort).join('; ') + '.'],
      margin: [0, 1, 0, 2],
      lineHeight: 1.15,
    });
  };

  pushGroup('Ban Giám đốc', leaders);
  pushGroup('Thư ký', secretaries);

  const byDept = new Map<string, Member[]>();
  for (const m of rest) {
    const dept = m.department?.trim() || 'Khác';
    if (!byDept.has(dept)) byDept.set(dept, []);
    byDept.get(dept)!.push(m);
  }

  const sortedDepts = [...byDept.entries()].sort(([a], [b]) => {
    if (a === 'Khác') return 1;
    if (b === 'Khác') return -1;
    return a.localeCompare(b, 'vi');
  });

  for (const [dept, list] of sortedDepts) {
    pushGroup(`Phòng ${dept}`, list);
  }

  return { stack: blocks, margin: [0, 1, 0, 4] };
}

function paragraphsFromText(text: unknown): Content {
  const normalized = asText(text);
  if (!normalized.trim()) return { text: '(Không có nội dung)', italics: true, color: '#888' };
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  const bulletLines = lines.filter((l) => l.startsWith('-') || l.startsWith('•'));
  if (bulletLines.length >= Math.max(2, lines.length / 2)) {
    return {
      ul: lines.map((l) => l.replace(/^[-•]\s*/, '')),
      margin: [0, 1, 0, 4],
    };
  }
  return { text: normalized, margin: [0, 1, 0, 4], lineHeight: 1.15 };
}

function sectionHeader(index: number, title: string): Content {
  return {
    text: `${index}. ${title}`,
    style: 'sectionHeader',
    margin: [0, 6, 0, 3],
  };
}

/** Tên người phụ trách: ưu tiên thành viên đã gán, fallback text từ AI. */
function ownerText(
  item: { owner?: string; assignedMemberIds?: string[] },
  memberById: Map<string, Member>,
): string {
  const assigned = (item.assignedMemberIds ?? [])
    .map((id) => memberById.get(id))
    .filter((m): m is Member => Boolean(m))
    .map((m) => formatMemberDisplayName(m));
  if (assigned.length) return assigned.join(', ');
  return item.owner || '-';
}

export async function buildMinutesDoc(
  meeting: Meeting,
  members: Member[],
): Promise<TDocumentDefinitions> {
  const logo = await getCompanyLogoDataUrl();
  const memberById = new Map(members.map((m) => [m.id, m]));
  const summary = meeting.summary;
  const hasAttendeeSelection = meeting.attendees.length > 0;

  const content: Content[] = [
    // Logo nhỏ đặt ở góc trên bên trái (absolutePosition → không chiếm chỗ dọc,
    // chừa không gian cho nội dung).
    {
      image: logo,
      width: 64,
      absolutePosition: { x: 36, y: 26 },
    },
    { text: 'BIÊN BẢN CUỘC HỌP', style: 'docTitle', alignment: 'center', margin: [0, 4, 0, 0] },
    {
      text: meeting.title,
      style: 'meetingTitle',
      alignment: 'center',
      margin: [0, 2, 0, 8],
    },
    {
      columns: [
        {
          width: '*',
          text: [{ text: 'Thời gian: ', bold: true }, formatDateTime(meeting.datetime)],
        },
        {
          width: '*',
          text: [
            { text: 'Địa điểm: ', bold: true },
            meeting.location || '(chưa xác định)',
          ],
        },
      ],
      margin: [0, 0, 0, 6],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 523, y2: 0, lineWidth: 0.8, lineColor: '#1e66f5' }] },

    sectionHeader(1, 'Thành phần tham dự'),
    hasAttendeeSelection
      ? buildAttendeesPdfContent(meeting, members)
      : paragraphsFromText(summary?.attendees ?? ''),

    sectionHeader(2, 'Mục đích cuộc họp'),
    paragraphsFromText(summary?.purpose ?? ''),

    sectionHeader(3, 'Nội dung chính'),
    paragraphsFromText(summary?.mainContent ?? ''),

    sectionHeader(4, 'Trao đổi giữa Ban Giám đốc và các thành viên'),
    paragraphsFromText(summary?.discussion ?? ''),

    sectionHeader(5, 'Thống nhất & các vấn đề cần nghiên cứu / công việc phải làm'),
    paragraphsFromText(summary?.agreements ?? ''),
  ];

  if (summary?.actionItems?.length) {
    content.push({
      style: 'table',
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto'],
        body: [
          [
            { text: 'Công việc', style: 'tableHeader' },
            { text: 'Người phụ trách', style: 'tableHeader' },
            { text: 'Thời hạn', style: 'tableHeader' },
          ],
          ...summary.actionItems.map((a) => [
            a.task || '',
            ownerText(a, memberById),
            a.deadline || '-',
          ]),
        ],
      },
      layout: {
        fillColor: (rowIndex: number) => (rowIndex === 0 ? '#1e66f5' : null),
        hLineColor: () => '#dddddd',
        vLineColor: () => '#dddddd',
      },
      margin: [0, 3, 0, 4],
    });
  }

  if (meeting.includeSignatures) {
    content.push({
      columns: [
        {
          width: '*',
          stack: [
            { text: 'Thư ký', bold: true, alignment: 'center' },
            { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, alignment: 'center', color: '#888' },
          ],
        },
        {
          width: '*',
          stack: [
            { text: 'Chủ trì cuộc họp', bold: true, alignment: 'center' },
            { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, alignment: 'center', color: '#888' },
          ],
        },
      ],
      margin: [0, 24, 0, 0],
    });
  }

  return {
    pageSize: 'A4',
    pageMargins: [36, 32, 36, 32],
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.15 },
    content,
    footer: (currentPage, pageCount) =>
      pageCount > 1
        ? {
            text: `Trang ${currentPage}/${pageCount}`,
            alignment: 'center',
            fontSize: 8,
            color: '#999',
            margin: [0, 6, 0, 0],
          }
        : null,
    styles: {
      docTitle: { fontSize: 16, bold: true, color: '#1a43b3' },
      meetingTitle: { fontSize: 12, bold: true },
      sectionHeader: { fontSize: 11, bold: true, color: '#1e66f5' },
      tableHeader: { bold: true, color: 'white', fontSize: 9.5, margin: [0, 2, 0, 2] },
      table: { fontSize: 9.5 },
    },
  };
}

function fileName(meeting: Meeting): string {
  const safe = meeting.title.replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '_');
  return `BienBan_${safe || 'CuocHop'}.pdf`;
}

export async function downloadMinutes(meeting: Meeting, members: Member[]): Promise<void> {
  const pdfMake = await getPdfMake();
  const doc = await buildMinutesDoc(meeting, members);
  pdfMake.createPdf(doc).download(fileName(meeting));
}

export async function getMinutesBlob(meeting: Meeting, members: Member[]): Promise<Blob> {
  const pdfMake = await getPdfMake();
  const doc = await buildMinutesDoc(meeting, members);
  return new Promise((resolve, reject) => {
    try {
      pdfMake.createPdf(doc).getBlob((blob: Blob) => {
        resolve(blob);
      });
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}
