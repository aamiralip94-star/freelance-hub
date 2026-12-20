import React from "react";
import { Link } from "react-router-dom";

function isSafeInternalPath(url) {
  return typeof url === "string" && /^\/(?!\/)/.test(url) && !/[\s<>"]/.test(url);
}

function isSafeExternalUrl(url) {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const BARE_ROUTE_RE = /(\/(?:gig|seller-profile|sites|shops|people|categories|orders)\/[a-zA-Z0-9_-]+|\/(?:assistant|verification|search|become-seller|dashboard|inbox|favorites|notifications|settings|seller\/gigs\/new|seller\/website|seller\/marketing|seller\/gigs|seller\/orders|seller\/earnings|register|login))/g;

function renderBareRoutes(text, keyPrefix, linkClass) {
  if (!text) return null;
  const parts = [];
  let lastIndex = 0;
  let match;
  BARE_ROUTE_RE.lastIndex = 0;
  while ((match = BARE_ROUTE_RE.exec(text)) !== null) {
    const start = match.index;
    const prevChar = start > 0 ? text[start - 1] : "";
    if (/[a-zA-Z0-9:]/.test(prevChar)) {
      continue;
    }
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    const route = match[1];
    parts.push(
      <Link key={`${keyPrefix}-r-${start}`} to={route} className={linkClass}>
        {route}
      </Link>
    );
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length ? parts : text;
}

const INLINE_TOKEN_RE = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g;

function renderInline(line, keyPrefix, invert = false) {
  const linkClass = invert
    ? "underline font-medium text-white hover:opacity-90"
    : "underline font-medium text-primary hover:opacity-80";
  const codeClass = invert
    ? "px-1 py-0.5 rounded bg-white/20 font-mono text-[0.85em]"
    : "px-1 py-0.5 rounded bg-black/5 font-mono text-[0.85em]";

  const nodes = [];
  let last = 0;
  let m;
  INLINE_TOKEN_RE.lastIndex = 0;

  while ((m = INLINE_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) {
      nodes.push(renderBareRoutes(line.slice(last, m.index), `${keyPrefix}-t-${last}`, linkClass));
    }
    const token = m[0];
    if (token.startsWith("[")) {
      const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      if (lm) {
        const label = lm[1];
        const href = lm[2];
        if (isSafeInternalPath(href)) {
          nodes.push(
            <Link key={`${keyPrefix}-l-${m.index}`} to={href} className={linkClass}>
              {label}
            </Link>
          );
        } else if (isSafeExternalUrl(href)) {
          nodes.push(
            <a
              key={`${keyPrefix}-a-${m.index}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              {label}
            </a>
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${m.index}`} className="font-semibold">
          {renderBareRoutes(token.slice(2, -2), `${keyPrefix}-bt-${m.index}`, linkClass)}
        </strong>
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={`${keyPrefix}-c-${m.index}`} className={codeClass}>
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") || token.startsWith("_")) {
      nodes.push(
        <em key={`${keyPrefix}-i-${m.index}`} className="italic opacity-90">
          {renderBareRoutes(token.slice(1, -1), `${keyPrefix}-it-${m.index}`, linkClass)}
        </em>
      );
    }
    last = m.index + token.length;
  }

  if (last < line.length) {
    nodes.push(renderBareRoutes(line.slice(last), `${keyPrefix}-end`, linkClass));
  }
  return nodes;
}

export default function SafeAIMarkdown({ content, invert = false, className = "" }) {
  const raw = String(content || "");
  if (!raw) return null;

  const lines = raw.split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const start = i;
      i += 1;
      const codeLines = [];
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <pre
          key={`code-${start}`}
          className="rounded-lg bg-gray-900 text-emerald-100 p-3 text-xs font-mono overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (/^#{1,4}\s+/.test(trimmed)) {
      const text = trimmed.replace(/^#{1,4}\s+/, "");
      blocks.push(
        <div key={`h-${i}`} className="font-semibold text-[0.95em] pt-1">
          {renderInline(text, `h-${i}`, invert)}
        </div>
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="list-disc pl-4 space-y-0.5">
          {items.map((item, idx) => (
            <li key={`li-${start}-${idx}`}>{renderInline(item, `li-${start}-${idx}`, invert)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="list-decimal pl-4 space-y-0.5">
          {items.map((item, idx) => (
            <li key={`oli-${start}-${idx}`}>{renderInline(item, `oli-${start}-${idx}`, invert)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${start}`} className="leading-relaxed">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={`pl-${start}-${idx}`}>
            {idx > 0 && <br />}
            {renderInline(pl, `pl-${start}-${idx}`, invert)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className={`space-y-1.5 break-words ${className}`}>{blocks}</div>;
}
