// A release cannot be approved by Playwright when cases were silently skipped.
export default class RequiredResults {
  onBegin(config, suite) { this.tests = suite.allTests(); }
  onEnd(summary) {
    const incomplete = this.tests.filter(test =>
      test.expectedStatus !== 'passed' || test.results.length !== 1 || test.results[0].status !== 'passed');
    console.log('[CWS] Browser checks:', this.tests.length, 'incomplete or failed:', incomplete.length);
    for (const test of incomplete.slice(0, 20)) console.error('[CWS]', test.titlePath().join(' > '));
    if (summary.status !== 'passed' || !this.tests.length || incomplete.length) return {status:'failed'};
  }
}
