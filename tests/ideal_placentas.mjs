/**
 * 测试夹具（1.7.1）：没给器官时，每个胎生胎补一块理想胎盘（宫顶、效率 1、完整、彼此不相邻），
 * 器官的位置、拥挤与效率倍率恒为 1。整窝超容量（胎数超过母亲那一族的正常窝数）照样算。
 * 要量器官效果的测试自己给 nutrients。
 */
export function idealPlacentas(pregnant) {
  if (!pregnant || Array.isArray(pregnant.nutrients)) return;
  const fetuses = (pregnant.fetuses || []).filter((fetus) => (fetus.embryoType || '胎生') === '胎生' && !fetus.pendingImplantation && !fetus.nestedInEmbryoId);
  const spots = [[-2, 'posterior'], [2, 'posterior'], [-2, 'anterior'], [2, 'anterior'], [0, 'posterior']];
  pregnant.nutrients = fetuses.map((fetus, i) => {
    fetus.nutrientId = i + 1;
    const [side, face] = spots[i % spots.length];
    return { id: i + 1, kind: 'placenta', embryoIds: [fetus.embryoId], state: 'active', integrity: 1, efficiency: 1, position: { side, height: -3, face } };
  });
}
