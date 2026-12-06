// Function body executed by the Studio trace runner. All edges are undirected.
const {start, goal, edges, heuristic} = input;
const cost = new Map([[start, 0]]);
const parent = new Map();
const open = new Set([start]);
const graph = new GraphTracer("Bản đồ");
const priority = node => cost.get(node) + heuristic[node];
const ordered = () => [...open].sort((a, b) => priority(a) - priority(b) || a.localeCompare(b));

while (open.size) {
 const current = ordered()[0];
 open.delete(current);
 graph.visit(current, parent.get(current), cost.get(current));
 const changes = [];
 if (current !== goal) {
  for (const [from, to, weight] of edges) {
   const next = from === current ? to : to === current ? from : null;
   if (next === null) continue;
   const candidate = cost.get(current) + weight;
   if (candidate >= (cost.get(next) ?? Infinity)) continue;
   changes.push({node:next, previous:cost.get(next) ?? null, cost:candidate});
   cost.set(next, candidate);
   parent.set(next, current);
   open.add(next);
  }
 }
 emit({current, changes, parent:Object.fromEntries(parent), g:cost.get(current), h:heuristic[current],
  queue:ordered().map(node => ({node, g:cost.get(node), h:heuristic[node], f:priority(node)}))});
 if (current === goal) {
  const path = [goal];
  while (path[0] !== start) path.unshift(parent.get(path[0]));
  return {path, cost:cost.get(goal)};
 }
}
return {path:[], cost:null};
