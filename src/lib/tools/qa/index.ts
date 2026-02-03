/**
 * QA Tools Module
 *
 * Tools for QA test automation - scaffold projects, record steps, manage files.
 *
 * Two patterns are available:
 * 1. `qaToolSchemas` - Schemas only (for reference/validation)
 * 2. `createQATools({ session, dataStream, chatId })` - Full tools with execute functions
 */

// Tool definitions with execute functions (AI SDK v6)
export {
  createQATools,
  qaScaffoldProject,
  qaCreateTestCase,
  qaRecordStep,
  qaReadFile,
  qaWriteFile,
  qaDeleteFile,
  QA_TOOL_NAMES,
  isQATool,
  type QAToolName,
} from './qa.tools';

// Legacy schemas (for reference)
export { qaToolSchemas } from './qa.definitions';

// Types
export type {
  QAStepAction,
  QAStepStatus,
  QATestCaseStatus,
  QAFileType,
  QAStepParams,
  QAStepMetadata,
  QATestCaseMetadata,
  QAProjectMetadata,
  QAProjectFile,
  QAStep,
  QATestCase,
  QAProject,
} from './qa.types';

// Code generation
export {
  generateStepCode,
  appendStepToSpec,
  appendTestCaseToSpec,
  inferFileType,
  refToSelector,
  titleToFilename,
} from './qa.codegen';

// Templates
export {
  generatePlaywrightConfig,
  generatePackageJson,
  generateTsConfig,
  generateSetupScript,
  generateReadme,
  generateBaseFixture,
  generateSpecFile,
  generateTestCaseBlock,
  getScaffoldFiles,
} from './qa.templates';
