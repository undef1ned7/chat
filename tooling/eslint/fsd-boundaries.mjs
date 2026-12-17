import path from 'node:path';
const layers = ['shared', 'entities', 'features', 'widgets', 'pages', 'app'];
export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      upward: 'FSD imports must point to lower layers.',
      lateral: 'Independent slices cannot import each other.',
      publicApi: 'Import another slice through its public index API.',
    },
  },
  create(context) {
    const filename = context.filename.replace(/\\/g, '/');
    const marker = '/apps/web/src/';
    const index = filename.lastIndexOf(marker);
    if (index < 0) return {};
    const sourcePath = filename.slice(index + marker.length);
    const [sourceLayer, sourceSlice] = sourcePath.split('/');
    const sourceLevel = layers.indexOf(sourceLayer);
    function check(node, value) {
      if (typeof value !== 'string') return;
      const targetPath = value.startsWith('@/')
        ? path.posix.normalize(value.slice(2))
        : value.startsWith('.')
          ? path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), value))
          : undefined;
      if (!targetPath) return;
      const segments = targetPath.replace(/\.(tsx?|jsx?)$/, '').split('/');
      const [targetLayer, targetSlice] = segments;
      const targetLevel = layers.indexOf(targetLayer);
      if (sourceLevel < 0 || targetLevel < 0) return;
      if (targetLevel > sourceLevel) {
        context.report({ node, messageId: 'upward' });
        return;
      }
      const sliced = targetLayer !== 'shared' && targetLayer !== 'app';
      const sameSlice = sourceLayer === targetLayer && sourceSlice === targetSlice;
      if (sliced && sourceLayer === targetLayer && !sameSlice) {
        context.report({ node, messageId: 'lateral' });
        return;
      }
      if (
        sliced &&
        !sameSlice &&
        segments.length > 2 &&
        !(segments.length === 3 && segments[2] === 'index')
      )
        context.report({ node, messageId: 'publicApi' });
    }
    return {
      ImportDeclaration: (node) => check(node, node.source.value),
      ExportNamedDeclaration: (node) => node.source && check(node, node.source.value),
      ExportAllDeclaration: (node) => check(node, node.source.value),
      ImportExpression: (node) => check(node, node.source.value),
    };
  },
};
