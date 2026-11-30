const Fragment = "#fragment";
const jsxs = (nodeName, attributes = { children: [] }) => {
  if (nodeName === Fragment) {
    return attributes.children || [];
  }
  if (typeof nodeName === "function")
    return nodeName(attributes, attributes.children);
  const { children, ...attrs } = attributes;
  if (children) {
    return { isSkruvDom: true, t: nodeName, c: [attrs, children] };
  }
  return { isSkruvDom: true, t: nodeName, c: [attrs] };
};
const jsx = jsxs;
const jsxDEV = jsxs;
export {
  Fragment,
  jsx,
  jsxDEV,
  jsxs
};
