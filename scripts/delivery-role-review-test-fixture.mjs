export function deliveryReviewFixture(roleId, bindings) {
  const dimensions = roleId === 'ui-designer' ? ['hierarchy', 'visualConsistency', 'responsiveStates'] : roleId === 'frontend-engineer' ? ['sourceParity', 'runtimeBehavior', 'responsiveStates'] : [];
  return dimensions.map(dimension => ({ dimension, verdict: 'passed', rationale: '合成测试夹具模拟专业人员对交付证据的判断。', evidence: bindings.map(item => item.path) }));
}
