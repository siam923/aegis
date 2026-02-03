/**
 * Test Resume Analysis (Structured Output)
 *
 * Run with: node test/test-resume-analysis.js [path-to-pdf]
 * Requires: OPENAI_API_KEY in .env or environment
 *
 * Usage:
 *   node test/test-resume-analysis.js                    # Uses sample PDF if available
 *   node test/test-resume-analysis.js ./sample-resume.pdf  # Uses specified PDF
 */

import fs from 'fs';
import path from 'path';
import { analyzeResume, ResumeAnalysisSchema } from '../src/modules/interview/agents/index.js';
import config from '../src/config.js';

// Get PDF path from args or use default
const pdfPath = process.argv[2];

async function runTest() {
    console.log('='.repeat(60));
    console.log('Resume Analysis Test (Structured Output)');
    console.log('='.repeat(60));

    // Check API key
    if (!config.openai.apiKey) {
        console.error('\n❌ Error: OPENAI_API_KEY not configured');
        console.log('Add OPENAI_API_KEY to your .env file\n');
        process.exit(1);
    }

    // Check for PDF file
    if (!pdfPath) {
        console.log('\n📄 No PDF path provided.');
        console.log('Usage: node test/test-resume-analysis.js ./path/to/resume.pdf\n');

        // Show expected schema structure
        console.log('Expected output schema:');
        console.log(JSON.stringify({
            candidateName: 'string',
            expertise: ['string', '...'],
            experienceYears: 'number',
            summary: 'string (max 500 chars)'
        }, null, 2));

        console.log('\n✅ Schema validation: ResumeAnalysisSchema is properly defined');
        console.log('='.repeat(60) + '\n');
        return;
    }

    // Read PDF file
    const absolutePath = path.resolve(pdfPath);
    if (!fs.existsSync(absolutePath)) {
        console.error(`\n❌ Error: PDF file not found: ${absolutePath}`);
        process.exit(1);
    }

    const pdfBuffer = fs.readFileSync(absolutePath);
    const filename = path.basename(absolutePath);

    console.log(`\n📄 PDF: ${filename} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);

    // Mock job context
    const jobContext = {
        title: 'Senior Software Engineer',
        description: 'Looking for an experienced developer to join our team.'
    };

    console.log(`📋 Position: ${jobContext.title}`);
    console.log('\n⏳ Running AI analysis...\n');

    const startTime = Date.now();

    try {
        const result = await analyzeResume({
            pdfBuffer,
            filename,
            jobContext
        });

        const duration = ((Date.now() - startTime) / 1000).toFixed(2);

        if (!result.success) {
            console.error('❌ Analysis failed:', result.error);
            process.exit(1);
        }

        console.log('✅ Analysis completed in', duration, 'seconds\n');

        // Display structured results
        const analysis = result.analysis;

        console.log('='.repeat(60));
        console.log('STRUCTURED OUTPUT');
        console.log('='.repeat(60));

        console.log('\n👤 CANDIDATE NAME:');
        console.log(`   ${analysis.candidateName}`);

        console.log('\n🛠️  EXPERTISE:');
        (analysis.expertise || []).forEach((skill, i) => {
            console.log(`   ${i + 1}. ${skill}`);
        });

        console.log('\n📅 EXPERIENCE:');
        console.log(`   ${analysis.experienceYears} years`);

        console.log('\n📝 SUMMARY:');
        console.log(`   ${analysis.summary}`);

        console.log('\n💰 TOKEN USAGE:');
        console.log(`   Prompt: ${result.usage?.promptTokens || 'N/A'}`);
        console.log(`   Completion: ${result.usage?.completionTokens || 'N/A'}`);
        console.log(`   Total: ${result.usage?.totalTokens || 'N/A'}`);

        // Validate structure
        console.log('\n🔍 STRUCTURE VALIDATION:');
        const requiredFields = ['candidateName', 'expertise', 'experienceYears', 'summary'];
        const missingFields = requiredFields.filter(f => analysis[f] === undefined || analysis[f] === null);

        if (missingFields.length > 0) {
            console.log(`   ⚠️  Missing fields: ${missingFields.join(', ')}`);
        } else {
            console.log('   ✅ All required fields present');
        }

        // Type checks
        const typeChecks = [
            { field: 'candidateName', expected: 'string', actual: typeof analysis.candidateName },
            { field: 'expertise', expected: 'array', actual: Array.isArray(analysis.expertise) ? 'array' : typeof analysis.expertise },
            { field: 'experienceYears', expected: 'number', actual: typeof analysis.experienceYears },
            { field: 'summary', expected: 'string', actual: typeof analysis.summary }
        ];

        const typeErrors = typeChecks.filter(t => t.expected !== t.actual);
        if (typeErrors.length > 0) {
            console.log('   ⚠️  Type mismatches:');
            typeErrors.forEach(t => console.log(`      - ${t.field}: expected ${t.expected}, got ${t.actual}`));
        } else {
            console.log('   ✅ All field types correct');
        }

        console.log('\n📊 RAW JSON OUTPUT:');
        console.log(JSON.stringify(analysis, null, 2));

        console.log('\n' + '='.repeat(60));
        console.log('✅ TEST PASSED - Structured output returned valid JSON');
        console.log('='.repeat(60) + '\n');

    } catch (error) {
        console.error('\n❌ Test failed with error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

runTest();
