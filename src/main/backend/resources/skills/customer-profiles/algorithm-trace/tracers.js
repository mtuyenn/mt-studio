// Graph and array tracer APIs from algorithm-visualizer/tracers.js at 4db510d (MIT).
// See docs/licenses/algorithm-visualizer-tracers.txt. The recorder is local to one execution.
let nextTracer = 0;
let commands = [];
class Tracer {
 constructor(title) { this.id = ++nextTracer; this.command('create', [this.constructor.name, title]); }
 command(method, args) {
  if (commands.length >= 256) throw Error('Too many tracer commands between steps');
  commands.push([this.id, method, JSON.parse(JSON.stringify(Array.from(args)))]);
 }
 static delay(line) { emit({line}); }
 reset() { this.command('reset', []); }
}
class Array2DTracer extends Tracer {
  /**
   * Set a two-dimensional array to visualize.
   *
   * @param array2d
   */
  set(array2d) {
    this.command("set", arguments);
  }
  /**
   * Notify that a value has been changed.
   *
   * @param x The row index of the array.
   * @param y The column index of the array.
   * @param v The new value to change to.
   */
  patch(x, y, v) {
    this.command("patch", arguments);
  }
  /**
   * Stop notifying that a value has been changed.
   *
   * @param x The row index of the array.
   * @param y The column index of the array.
   */
  depatch(x, y) {
    this.command("depatch", arguments);
  }
  /**
   * Select indices of the array.
   *
   * @param sx The row index to select inclusively from.
   * @param sy The column index to select inclusively from.
   * @param ex The row index to select inclusively to. If omitted, it will only select index `sx`.
   * @param ey The column index to select inclusively to. If omitted, it will only select index `sy`.
   */
  select(sx, sy, ex, ey) {
    this.command("select", arguments);
  }
  /**
   * Select indices of a row of the array.
   *
   * @param x The row index to select.
   * @param sy The column index to select inclusively from.
   * @param ey The column index to select inclusively to.
   */
  selectRow(x, sy, ey) {
    this.command("selectRow", arguments);
  }
  /**
   * Select indices of a column of the array.
   *
   * @param y The column index to select.
   * @param sx The row index to select inclusively from.
   * @param ex The row index to select inclusively to.
   */
  selectCol(y, sx, ex) {
    this.command("selectCol", arguments);
  }
  /**
   * Stop selecting indices of the array.
   *
   * @param sx The row index to stop selecting inclusively from.
   * @param sy The column index to stop selecting inclusively from.
   * @param ex The row index to stop selecting inclusively to. If omitted, it will only stop selecting index `sx`.
   * @param ey The column index to stop selecting inclusively to. If omitted, it will only stop selecting index `sy`.
   */
  deselect(sx, sy, ex, ey) {
    this.command("deselect", arguments);
  }
  /**
   * Stop selecting indices of a row of the array.
   *
   * @param x The row index to stop selecting.
   * @param sy The column index to stop selecting inclusively from.
   * @param ey The column index to stop selecting inclusively to.
   */
  deselectRow(x, sy, ey) {
    this.command("deselectRow", arguments);
  }
  /**
   * Stop selecting indices of a column of the array.
   *
   * @param y The column index to stop selecting.
   * @param sx The row index to stop selecting inclusively from.
   * @param ex The row index to stop selecting inclusively to.
   */
  deselectCol(y, sx, ex) {
    this.command("deselectCol", arguments);
  }
}

class Array1DTracer extends Tracer {
  /**
   * Set an array to visualize.
   *
   * @param array1d
   */
  set(array1d) {
    this.command("set", arguments);
  }
  /**
   * Notify that a value has been changed.
   *
   * @param x The index of the array.
   * @param v The new value to change to.
   */
  patch(x, v) {
    this.command("patch", arguments);
  }
  /**
   * Stop notifying that a value has been changed.
   *
   * @param x The index of the array.
   */
  depatch(x) {
    this.command("depatch", arguments);
  }
  /**
   * Select indices of the array.
   *
   * @param sx The index to select inclusively from.
   * @param ex The index to select inclusively to. If omitted, it will only select index `sx`.
   */
  select(sx, ex) {
    this.command("select", arguments);
  }
  /**
   * Stop selecting indices of the array.
   *
   * @param sx The index to stop selecting inclusively from.
   * @param ex The index to stop selecting inclusively to. If omitted, it will only stop selecting index `sx`.
   */
  deselect(sx, ex) {
    this.command("deselect", arguments);
  }
  /**
   * Synchronize with a chart tracer.
   *
   * @param chartTracer
   */
  chart(chartTracer) {
    this.command("chart", arguments);
  }
}

class GraphTracer extends Tracer {
  /**
   * Set an adjacency matrix to visualize.
   *
   * @param array2d
   */
  set(array2d) {
    this.command("set", arguments);
  }
  /**
   * Make the graph directed.
   *
   * @param isDirected
   */
  directed(isDirected) {
    this.command("directed", arguments);
    return this;
  }
  /**
   * Make the graph weighted.
   *
   * @param isWeighted
   */
  weighted(isWeighted) {
    this.command("weighted", arguments);
    return this;
  }
  /**
   * Arrange nodes on a circular layout.
   */
  layoutCircle() {
    this.command("layoutCircle", arguments);
    return this;
  }
  /**
   * Arrange nodes on a tree layout.
   *
   * @param root The id of a root node.
   * @param sorted Whether to sort sibling nodes.
   */
  layoutTree(root, sorted) {
    this.command("layoutTree", arguments);
    return this;
  }
  /**
   * Arrange nodes randomly.
   */
  layoutRandom() {
    this.command("layoutRandom", arguments);
    return this;
  }
  /**
   * Add a node.
   *
   * @param id
   * @param weight
   * @param x The x position between `-160` and `+160`.
   * @param y The y position between `-160` and `+160`.
   */
  addNode(id, weight, x, y) {
    this.command("addNode", arguments);
  }
  /**
   * Update a node.
   *
   * @param id
   * @param weight
   * @param x The x position between `-160` and `+160`.
   * @param y The y position between `-160` and `+160`.
   */
  updateNode(id, weight, x, y) {
    this.command("updateNode", arguments);
  }
  /**
   * Remove a node.
   *
   * @param id
   */
  removeNode(id) {
    this.command("removeNode", arguments);
  }
  /**
   * Add an edge.
   *
   * @param source The id of the node where the edge starts.
   * @param target The id of the node where the edge ends.
   * @param weight
   */
  addEdge(source, target, weight) {
    this.command("addEdge", arguments);
  }
  /**
   * Update an edge.
   *
   * @param source The id of the node where the edge starts.
   * @param target The id of the node where the edge ends.
   * @param weight
   */
  updateEdge(source, target, weight) {
    this.command("updateEdge", arguments);
  }
  /**
   * Remove an edge.
   *
   * @param source The id of the node where the edge starts.
   * @param target The id of the node where the edge ends.
   */
  removeEdge(source, target) {
    this.command("removeEdge", arguments);
  }
  /**
   * Visit a node.
   *
   * @param target The id of the node to visit.
   * @param source The id of the node to visit from.
   * @param weight The weight of `target` to set to.
   */
  visit(target, source, weight) {
    this.command("visit", arguments);
  }
  /**
   * Leave after visiting a node.
   *
   * @param target The id of the node to leave.
   * @param source The id of the node to leave to.
   * @param weight The weight of `target` to set to.
   */
  leave(target, source, weight) {
    this.command("leave", arguments);
  }
  /**
   * Select a node.
   *
   * @param target The id of the node to select.
   * @param source The id of the node to select from.
   */
  select(target, source) {
    this.command("select", arguments);
  }
  /**
   * Stop selecting a node.
   *
   * @param target The id of the node to stop selecting.
   * @param source The id of the node to stop selecting from.
   */
  deselect(target, source) {
    this.command("deselect", arguments);
  }
  /**
   * Synchronize with a log tracer.
   *
   * @param logTracer
   */
  log(logTracer) {
    this.command("log", arguments);
  }
}

