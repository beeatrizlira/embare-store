import { ReactNode } from 'react';
import styles from './styles.module.scss';

interface MarkdownContentProps {
  content: string;
  variant?: 'default' | 'about';
}

function sanitizeHref(value: string): string {
  const href = value.trim();
  if (
    (href.startsWith('/') && !href.startsWith('//')) ||
    href.startsWith('#') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:')
  ) {
    return href;
  }

  if (/^https?:\/\//i.test(href)) {
    return href;
  }

  return '#';
}

function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

function parseInline(text: string, keyPrefix: string): ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const rawToken = match[0];
    const index = match.index ?? 0;

    if (index > lastIndex) {
      nodes.push(text.slice(lastIndex, index));
    }

    if (rawToken.startsWith('[')) {
      const parts = rawToken.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (parts) {
        const label = parts[1];
        const href = sanitizeHref(parts[2]);
        const external = isExternalHref(href);
        nodes.push(
          <a
            key={`${keyPrefix}-link-${tokenIndex}`}
            href={href}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(rawToken);
      }
    } else if (rawToken.startsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-strong-${tokenIndex}`}>
          {rawToken.slice(2, -2)}
        </strong>,
      );
    } else if (rawToken.startsWith('`')) {
      nodes.push(
        <code key={`${keyPrefix}-code-${tokenIndex}`}>
          {rawToken.slice(1, -1)}
        </code>,
      );
    } else if (rawToken.startsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-em-${tokenIndex}`}>{rawToken.slice(1, -1)}</em>,
      );
    } else {
      nodes.push(rawToken);
    }

    tokenIndex += 1;
    lastIndex = index + rawToken.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isHeadingLine(line: string): boolean {
  return /^#{1,6}\s+/.test(line);
}

function isUnorderedListLine(line: string): boolean {
  return /^[-*+]\s+/.test(line.trimStart());
}

function isOrderedListLine(line: string): boolean {
  return /^\d+\.\s+/.test(line.trimStart());
}

function isHorizontalRule(line: string): boolean {
  return /^-{3,}\s*$/.test(line.trim());
}

export default function MarkdownContent({
  content,
  variant = 'default',
}: MarkdownContentProps) {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const blocks: ReactNode[] = [];
  let index = 0;
  let blockKey = 0;

  while (index < lines.length) {
    const rawLine = lines[index];
    const line = rawLine.trim();

    if (!line) {
      index += 1;
      continue;
    }

    if (isHorizontalRule(line)) {
      blocks.push(<hr key={`hr-${blockKey}`} />);
      blockKey += 1;
      index += 1;
      continue;
    }

    if (isHeadingLine(line)) {
      const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const headingText = headingMatch[2].trim();
        const inlineNodes = parseInline(headingText, `h-${blockKey}`);

        if (level === 1) {
          blocks.push(<h1 key={`h-${blockKey}`}>{inlineNodes}</h1>);
        } else if (level === 2) {
          blocks.push(<h2 key={`h-${blockKey}`}>{inlineNodes}</h2>);
        } else if (level === 3) {
          blocks.push(<h3 key={`h-${blockKey}`}>{inlineNodes}</h3>);
        } else if (level === 4) {
          blocks.push(<h4 key={`h-${blockKey}`}>{inlineNodes}</h4>);
        } else if (level === 5) {
          blocks.push(<h5 key={`h-${blockKey}`}>{inlineNodes}</h5>);
        } else {
          blocks.push(<h6 key={`h-${blockKey}`}>{inlineNodes}</h6>);
        }

        blockKey += 1;
        index += 1;
        continue;
      }
    }

    if (isUnorderedListLine(line)) {
      const items: ReactNode[] = [];
      let itemIndex = 0;

      while (index < lines.length && isUnorderedListLine(lines[index])) {
        const itemText = lines[index].trimStart().replace(/^[-*+]\s+/, '');
        items.push(
          <li key={`ul-${blockKey}-${itemIndex}`}>
            {parseInline(itemText, `ul-${blockKey}-${itemIndex}`)}
          </li>,
        );
        itemIndex += 1;
        index += 1;
      }

      blocks.push(<ul key={`ul-${blockKey}`}>{items}</ul>);
      blockKey += 1;
      continue;
    }

    if (isOrderedListLine(line)) {
      const items: ReactNode[] = [];
      let itemIndex = 0;

      while (index < lines.length && isOrderedListLine(lines[index])) {
        const itemText = lines[index].trimStart().replace(/^\d+\.\s+/, '');
        items.push(
          <li key={`ol-${blockKey}-${itemIndex}`}>
            {parseInline(itemText, `ol-${blockKey}-${itemIndex}`)}
          </li>,
        );
        itemIndex += 1;
        index += 1;
      }

      blocks.push(<ol key={`ol-${blockKey}`}>{items}</ol>);
      blockKey += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];

      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        quoteLines.push(lines[index].trim().replace(/^>\s+/, ''));
        index += 1;
      }

      blocks.push(
        <blockquote key={`quote-${blockKey}`}>
          <p>{parseInline(quoteLines.join(' '), `quote-${blockKey}`)}</p>
        </blockquote>,
      );
      blockKey += 1;
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const currentLine = lines[index].trim();
      if (
        !currentLine ||
        isHeadingLine(currentLine) ||
        isUnorderedListLine(currentLine) ||
        isOrderedListLine(currentLine) ||
        isHorizontalRule(currentLine) ||
        currentLine.startsWith('> ')
      ) {
        break;
      }

      paragraphLines.push(currentLine);
      index += 1;
    }

    if (paragraphLines.length > 0) {
      blocks.push(
        <p key={`p-${blockKey}`}>
          {parseInline(paragraphLines.join(' '), `p-${blockKey}`)}
        </p>,
      );
      blockKey += 1;
    } else {
      index += 1;
    }
  }

  const rootClassName =
    variant === 'about'
      ? `${styles.markdown} ${styles.aboutVariant}`
      : styles.markdown;

  return <div className={rootClassName}>{blocks}</div>;
}
