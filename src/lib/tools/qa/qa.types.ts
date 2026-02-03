/**
 * QA Tool Types
 */

/** QA Step action types */
export type QAStepAction = 'navigate' | 'click' | 'fill' | 'press' | 'expect' | 'scroll';

/** QA Step status */
export type QAStepStatus = 'pending' | 'running' | 'passed' | 'failed';

/** QA Test case status - aggregated from steps */
export type QATestCaseStatus = 'pending' | 'running' | 'passed' | 'failed' | 'partial';

/** QA Project file types */
export type QAFileType = 'config' | 'test' | 'page' | 'fixture' | 'util' | 'script';

/** QA Step parameters */
export interface QAStepParams {
  selector?: string;
  value?: string;
  assertion?: string;
  direction?: 'up' | 'down';
  pixels?: number;
  frame?: string;
}

/** QA Step metadata stored in Document */
export interface QAStepMetadata {
  projectId: string;
  testCaseId: string;
  testCaseName: string;
  specFile: string;
  order: number;
  action: QAStepAction;
  params: QAStepParams;
  status: QAStepStatus;
  errorMessage?: string;
  lastRunAt?: Date;
}

/** QA Test case metadata stored in Document */
export interface QATestCaseMetadata {
  projectId: string;
  testCaseId: string;
  name: string;
  description?: string;
  specFile: string;
  order: number;
}

/** QA Project file metadata stored in Document */
export interface QAProjectMetadata {
  projectId: string;
  filePath: string;
  fileType: QAFileType;
}

/** QA Project file from API */
export interface QAProjectFile {
  id: string;
  path: string;
  content: string;
  fileType: QAFileType;
}

/** QA Step from API */
export interface QAStep {
  id: string;
  title: string;
  content: string;
  metadata: {
    qaStep: QAStepMetadata;
  };
  createdAt: string;
}

/** QA Test case from API */
export interface QATestCase {
  id: string;
  testCaseId: string;
  name: string;
  description?: string;
  specFile: string;
  order: number;
  steps: QAStep[];
  status: QATestCaseStatus;
  createdAt: string;
}

/** QA Project from API */
export interface QAProject {
  projectId: string | null;
  name: string;
  files: QAProjectFile[];
  testCases: QATestCase[];
}
