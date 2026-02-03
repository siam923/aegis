import { catchAsync } from '#utils/catchAsync.js';
import documentRepository from '../repositories/document.repository.js';
import JSZip from 'jszip';

/**
 * QA Controller - Handles QA project operations
 * Projects are stored as Documents with:
 * - metadata.qaProject: project files
 * - metadata.qaTestCase: test cases
 * - metadata.qaStep: individual steps (linked to test cases)
 */
class QAController {
  constructor() {
    this.getProject = catchAsync(this.getProject.bind(this));
    this.exportProject = catchAsync(this.exportProject.bind(this));
    this.updateStepStatus = catchAsync(this.updateStepStatus.bind(this));
  }

  /**
   * Compute aggregated status for a test case based on its steps
   */
  _computeTestCaseStatus(steps) {
    if (steps.length === 0) return 'pending';

    const statuses = steps.map((s) => s.metadata.qaStep.status);
    if (statuses.every((s) => s === 'passed')) return 'passed';
    if (statuses.some((s) => s === 'running')) return 'running';
    if (statuses.some((s) => s === 'failed')) return 'failed';
    if (statuses.some((s) => s === 'passed')) return 'partial';
    return 'pending';
  }

  /**
   * GET /api/history/qa/project/:chatId
   * Returns project files and test cases with their steps grouped
   */
  async getProject(req, res) {
    const { chatId } = req.params;
    const docs = await documentRepository.getDocumentsByChatId(chatId);

    // Separate documents by type
    const files = docs.filter((d) => d.metadata?.qaProject);
    const testCaseDocs = docs.filter((d) => d.metadata?.qaTestCase);
    const stepDocs = docs.filter((d) => d.metadata?.qaStep);

    // Sort test cases by order
    testCaseDocs.sort(
      (a, b) => (a.metadata.qaTestCase.order || 0) - (b.metadata.qaTestCase.order || 0)
    );

    const projectId = files[0]?.metadata?.qaProject?.projectId || null;

    // Build test cases with their steps grouped
    const testCases = testCaseDocs.map((tc) => {
      const tcMeta = tc.metadata.qaTestCase;

      // Get and sort steps for this test case
      const steps = stepDocs
        .filter((s) => s.metadata.qaStep.testCaseId === tcMeta.testCaseId)
        .sort((a, b) => (a.metadata.qaStep.order || 0) - (b.metadata.qaStep.order || 0))
        .map((s) => ({
          id: s.id,
          title: s.title,
          content: s.content,
          metadata: s.metadata,
          createdAt: s.createdAt,
        }));

      return {
        id: tc.id,
        testCaseId: tcMeta.testCaseId,
        name: tcMeta.name,
        description: tcMeta.description,
        specFile: tcMeta.specFile,
        order: tcMeta.order,
        steps,
        status: this._computeTestCaseStatus(steps),
        createdAt: tc.createdAt,
      };
    });

    res.json({
      projectId,
      name:
        files.find((f) => f.metadata?.qaProject?.fileType === 'config')?.title?.replace('.config.ts', '') ||
        'Test Project',
      files: files.map((f) => ({
        id: f.id,
        path: f.metadata.qaProject.filePath,
        content: f.content,
        fileType: f.metadata.qaProject.fileType,
      })),
      testCases,
    });
  }

  /**
   * POST /api/history/qa/project/:chatId/export
   * Exports the project as a zip file
   */
  async exportProject(req, res) {
    const { chatId } = req.params;
    const docs = await documentRepository.getDocumentsByChatId(chatId);

    const files = docs.filter(d => d.metadata?.qaProject);

    if (files.length === 0) {
      return res.status(404).json({ error: 'No project files found' });
    }

    const zip = new JSZip();

    for (const file of files) {
      const filePath = file.metadata.qaProject.filePath;
      zip.file(filePath, file.content);
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="qa-tests-${chatId}.zip"`,
    });
    res.send(buffer);
  }

  /**
   * PATCH /api/history/qa/step/:stepId/status
   * Updates a step's status (running, passed, failed)
   */
  async updateStepStatus(req, res) {
    const { stepId } = req.params;
    const { status, errorMessage } = req.body;

    const doc = await documentRepository.getDocumentById(stepId);
    if (!doc || !doc.metadata?.qaStep) {
      return res.status(404).json({ error: 'Step not found' });
    }

    await documentRepository.updateByDocumentId(stepId, {
      'metadata.qaStep.status': status,
      'metadata.qaStep.errorMessage': errorMessage || null,
      'metadata.qaStep.lastRunAt': new Date(),
    });

    res.json({ success: true, stepId, status });
  }
}

export default new QAController();
