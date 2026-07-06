import { Fragment, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

/**
 * Renderer Markdown tối giản (không cần thư viện ngoài) đủ dùng cho hồ sơ công ty:
 * hỗ trợ tiêu đề (#..####), danh sách gạch đầu dòng, đường kẻ ngang, đoạn văn và
 * định dạng inline **đậm**, *nghiêng*, `mã`.
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-800">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] text-primary-700">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

interface MarkdownProps {
  content: string;
  className?: string;
}

export function Markdown({ content, className }: MarkdownProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];
  let paraBuffer: string[] = [];
  let key = 0;

  const flushList = () => {
    if (!listBuffer.length) return;
    const items = [...listBuffer];
    listBuffer = [];
    blocks.push(
      <ul key={`ul-${key++}`} className="my-1.5 space-y-1 pl-1">
        {items.map((it, idx) => (
          <li key={idx} className="flex gap-2 text-sm leading-relaxed text-slate-700">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary-400" />
            <span>{renderInline(it, `li-${key}-${idx}`)}</span>
          </li>
        ))}
      </ul>,
    );
  };

  const flushPara = () => {
    if (!paraBuffer.length) return;
    const text = paraBuffer.join(' ');
    paraBuffer = [];
    blocks.push(
      <p key={`p-${key++}`} className="my-1.5 text-sm leading-relaxed text-slate-700">
        {renderInline(text, `p-${key}`)}
      </p>,
    );
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      flushPara();
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      flushList();
      flushPara();
      const level = trimmed.match(/^#+/)![0].length;
      const text = trimmed.replace(/^#+\s+/, '');
      const sizes = ['text-lg', 'text-base', 'text-sm', 'text-sm', 'text-xs', 'text-xs'];
      blocks.push(
        <p
          key={`h-${key++}`}
          className={cn(
            'mb-1 mt-3 font-semibold text-slate-900 first:mt-0',
            sizes[level - 1] ?? 'text-sm',
            level <= 2 && 'border-b border-slate-100 pb-1',
          )}
        >
          {renderInline(text, `h-${key}`)}
        </p>,
      );
      continue;
    }

    if (/^([-*])\s+/.test(trimmed)) {
      flushPara();
      listBuffer.push(trimmed.replace(/^([-*])\s+/, ''));
      continue;
    }

    if (/^(-{3,}|_{3,}|\*{3,})$/.test(trimmed)) {
      flushList();
      flushPara();
      blocks.push(<hr key={`hr-${key++}`} className="my-3 border-slate-100" />);
      continue;
    }

    paraBuffer.push(trimmed);
  }
  flushList();
  flushPara();

  return <div className={cn('max-w-none', className)}>{blocks.length ? blocks : <Fragment />}</div>;
}
