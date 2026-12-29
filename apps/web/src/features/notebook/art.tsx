import { ArrowLeft, ArrowRight } from "lucide-react";
import { Fragment, type CSSProperties } from "react";
import type { LocalArt, LocalTreeNode } from "./types";

// Hình minh hoạ trong một khối của trang sổ. Mọi hình vẽ từ dữ liệu bằng HTML + CSS (notebook.css): chữ chọn được, đọc được bằng trình đọc màn hình, tự xuống dòng ở điện thoại.

// Tên dài như DataSourceAutoConfiguration không vừa một dòng ở điện thoại: cho xuống dòng ở ranh giới chữ hoa hoặc sau dấu chấm,
// ngoặc, thay vì bẻ giữa một từ ("Configu-ration"). Tên ngắn hơn 14 ký tự để nguyên. Cả tên là một khối: còn vừa một dòng thì xuống nguyên tên, dài hơn dòng mới tách.
export function Breakable({ text }: { text: string }) {
  return text.split(/(\S{14,})/).map((run, index) =>
    index % 2 === 0 ? (
      run
    ) : (
      <span key={index} className="nb-name">
        {run.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[.(<,/=_:@])(?=[\p{L}"@(])|(?<=:)(?=\d)/u).map((piece, at) => (
          <Fragment key={at}>
            {at > 0 && <wbr />}
            {piece}
          </Fragment>
        ))}
      </span>
    ),
  );
}

// Chữ trong dữ liệu: `code` thành chữ mono, còn lại là chữ thường (không HTML).
export function Inline({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(`[^`]+`)/)
        .map((part, index) =>
          part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={index}><Breakable text={part.slice(1, -1)} /></code> : <Breakable key={index} text={part} />,
        )}
    </>
  );
}

export function Art({ art }: { art: LocalArt }) {
  switch (art.kind) {
    case "table":
      return (
        <table className="nb-table">
          <thead>
            <tr>
              {art.head.map((cell, index) => (
                <th key={index} scope="col">
                  <Inline text={cell} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {art.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index}>
                    <Inline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "code":
      return (
        <div className="nb-code">
          {art.lines.map((line, index) => (
            <code key={index}>
              <Breakable text={line.code} />
              {line.note && <span className="nb-code-note">{line.note}</span>}
            </code>
          ))}
        </div>
      );
    case "flow":
      return (
        <ol className="nb-flow">
          {art.steps.map((step, index) => (
            <li key={index}>
              <span className="nb-flow-step">
                <Inline text={step} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "layers":
      return (
        <ol className="nb-layers">
          {art.items.map((item, index) => (
            <li key={index} style={{ "--depth": index } as CSSProperties}>
              <strong>
                <Inline text={item.label} />
              </strong>
              {item.note && (
                <span>
                  <Inline text={item.note} />
                </span>
              )}
            </li>
          ))}
        </ol>
      );
    case "compare":
      return (
        <div className="nb-compare">
          {art.sides.map((side, index) => (
            <section key={index}>
              <h4>
                <Inline text={side.name} />
              </h4>
              <ul>
                {side.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      );
    case "tree":
      return (
        <ul className="nb-tree">
          <Node node={art.root} />
        </ul>
      );
    case "lanes":
      return (
        <div className="nb-lanes">
          <div className="nb-lanes-head">
            {art.lanes.map((lane, index) => (
              <span key={index}>
                <Inline text={lane} />
              </span>
            ))}
          </div>
          <ol>
            {art.steps.map((step, index) => (
              <li key={index} data-lane={step.lane} data-bad={step.bad || undefined}>
                <span className="sr-only">{art.lanes[step.lane]}: </span>
                <span className="nb-lanes-step">
                  <Inline text={step.text} />
                </span>
                {step.to && (step.lane === 0 ? <ArrowRight aria-hidden /> : <ArrowLeft aria-hidden />)}
              </li>
            ))}
          </ol>
        </div>
      );
    case "slots":
      return (
        <dl className="nb-slots">
          {art.rows.map((row, index) => (
            <div key={index}>
              <dt>
                <Inline text={row.label} />
              </dt>
              <dd>
                {row.items.length === 0 && <span data-empty="" aria-hidden />}
                {row.items.map((item, itemIndex) => (
                  <span key={itemIndex}>
                    <Inline text={item} />
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      );
    case "bars": {
      const max = Math.max(...art.bars.map((bar) => bar.value));
      return (
        <dl className="nb-bars">
          {art.bars.map((bar, index) => (
            <div key={index}>
              <dt>
                <Inline text={bar.label} />
              </dt>
              <dd>
                <span className="nb-bar" style={{ width: `${Math.max(1.5, (bar.value / max) * 100)}%` }} aria-hidden />
                <span>
                  <Inline text={bar.show} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
      );
    }
  }
}

function Node({ node }: { node: LocalTreeNode }) {
  return (
    <li>
      <span className="nb-tree-node">
        <strong>
          <Inline text={node.label} />
        </strong>
        {node.note && (
          <span>
            <Inline text={node.note} />
          </span>
        )}
      </span>
      {node.children && (
        <ul>
          {node.children.map((child, index) => (
            <Node key={index} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}
