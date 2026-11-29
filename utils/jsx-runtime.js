const Fragment = "#fragment";
const aliases = {
  svgA: "a",
  svgScript: "script",
  svgStyle: "style",
  svgTitle: "title",
  atomTitle: "title",
  atomLink: "link",
  atomSummary: "summary",
  atomSource: "source"
};
const jsxs = (nodeName, attributes = { children: [] }) => {
  if (nodeName === Fragment) {
    return attributes.children || [];
  }
  if (typeof nodeName === "function")
    return nodeName(attributes, attributes.children);
  const t = aliases[nodeName] || nodeName;
  const { children, ...attrs } = attributes;
  if (children) {
    return { isSkruvDom: true, t, c: [attrs, children] };
  }
  return { isSkruvDom: true, t, c: [attrs] };
};
const jsx = jsxs;
const jsxDEV = jsxs;
export {
  Fragment,
  jsx,
  jsxDEV,
  jsxs
};
