import { test } from 'node:test'
import { workflowBenchmark } from '../scripts/workflow-benchmark.ts'

for (const [name, run] of Object.entries(workflowBenchmark().workloads)) {
  test(`Synthetic benchmark correctness: ${name}`, run)
}
