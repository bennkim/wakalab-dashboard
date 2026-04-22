import type { ReactNode } from 'react';
import CodeBlock from './CodeBlock';
import SchemaTable, { type FieldDef } from './SchemaTable';

const METHOD_STYLES: Record<string, { bg: string; text: string }> = {
  GET: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
  POST: { bg: 'bg-blue-50', text: 'text-blue-700' },
  DELETE: { bg: 'bg-red-50', text: 'text-red-700' },
  PUT: { bg: 'bg-amber-50', text: 'text-amber-700' },
};

interface Props {
  id: string;
  method: string;
  path: string;
  title: string;
  description: string;
  authRequired?: boolean;
  requestFields?: FieldDef[];
  responseFields?: FieldDef[];
  curlExample?: string;
  responseExample?: string;
  children?: ReactNode;
}

export default function EndpointSection({
  id,
  method,
  path,
  title,
  description,
  authRequired = true,
  requestFields,
  responseFields,
  curlExample,
  responseExample,
  children,
}: Props) {
  const ms = METHOD_STYLES[method] || METHOD_STYLES.GET;

  return (
    <section id={id} className="scroll-mt-24">
      {/* Title */}
      <h3 className="text-lg font-bold text-gray-900 mb-2">{title}</h3>

      {/* Method + Path badge */}
      <div className="flex items-center gap-2 mb-3">
        <span className={`text-xs font-bold px-2 py-1 rounded-md ${ms.bg} ${ms.text}`}>
          {method}
        </span>
        <code className="text-sm font-mono text-gray-700 bg-gray-100 px-2.5 py-1 rounded-md">
          {path}
        </code>
        {authRequired && (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 border border-amber-200/60">
            인증 필요
          </span>
        )}
      </div>

      {/* Description */}
      <p className="text-sm text-gray-600 leading-relaxed mb-5">{description}</p>

      <div className="space-y-4">
        {/* Request */}
        {requestFields && requestFields.length > 0 && (
          <SchemaTable fields={requestFields} title="Request Body" />
        )}

        {/* Curl Example */}
        {curlExample && <CodeBlock code={curlExample} language="bash" title="Example Request" />}

        {/* Response Schema */}
        {responseFields && responseFields.length > 0 && (
          <SchemaTable fields={responseFields} title="Response" />
        )}

        {/* Response Example */}
        {responseExample && (
          <CodeBlock code={responseExample} language="json" title="Example Response" />
        )}

        {/* Mock UI Preview slot */}
        {children}
      </div>
    </section>
  );
}
