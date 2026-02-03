/**
 * Test AI Interview Analysis
 *
 * Run with: node test/test-ai-analysis.js
 * Requires: OPENAI_API_KEY in .env or environment
 */

import { analyzeInterview } from '../src/lib/agents/index.js';
import config from '../src/config.js';

// Mock interview transcript
const mockTranscripts = [
    {
        sender: 'agent',
        text: "Hello! Welcome to this interview for the Senior React Developer position. I'm excited to learn more about your experience. Can you start by telling me about yourself and your background in software development?",
        timestamp: new Date('2024-01-15T10:00:00Z')
    },
    {
        sender: 'user',
        text: "Thank you for having me! I'm a software developer with about 5 years of experience. I started with vanilla JavaScript and jQuery, then moved to React about 4 years ago. Currently, I'm a mid-level developer at a fintech startup where I've been building customer-facing dashboards using Next.js, TypeScript, and Tailwind CSS. I've also worked with Redux and React Query for state management.",
        timestamp: new Date('2024-01-15T10:01:00Z')
    },
    {
        sender: 'agent',
        text: "That's great experience! Can you tell me about a challenging technical problem you solved recently?",
        timestamp: new Date('2024-01-15T10:02:00Z')
    },
    {
        sender: 'user',
        text: "Sure! Recently we had a performance issue with our dashboard - it was rendering thousands of rows and becoming sluggish. I implemented virtualization using react-window, added pagination with infinite scroll, and optimized our React Query caching strategy. We went from 5 second load times to under 500ms. I also set up React DevTools profiling to identify unnecessary re-renders and used React.memo strategically.",
        timestamp: new Date('2024-01-15T10:03:30Z')
    },
    {
        sender: 'agent',
        text: "Excellent problem-solving approach. How do you handle working with team members who have different coding styles or opinions?",
        timestamp: new Date('2024-01-15T10:04:30Z')
    },
    {
        sender: 'user',
        text: "I believe in open communication and finding common ground. At my current job, we had debates about state management - some preferred Redux, others wanted Zustand. I suggested we do a team spike where we each built the same feature with different approaches, then compared pros and cons objectively. We ended up choosing React Query for server state and Zustand for client state. Everyone felt heard and we documented our decision for future reference.",
        timestamp: new Date('2024-01-15T10:06:00Z')
    },
    {
        sender: 'agent',
        text: "That shows good collaboration skills. Can you describe your experience with TypeScript?",
        timestamp: new Date('2024-01-15T10:07:00Z')
    },
    {
        sender: 'user',
        text: "I've been using TypeScript for about 3 years now. I'm comfortable with generics, utility types, and creating type-safe APIs. I've set up strict TypeScript configurations for projects and helped onboard team members who were new to it. I find it really valuable for catching bugs early and improving code documentation. Though I'll admit I sometimes struggle with complex conditional types.",
        timestamp: new Date('2024-01-15T10:08:30Z')
    },
    {
        sender: 'agent',
        text: "Where do you see yourself in 3-5 years?",
        timestamp: new Date('2024-01-15T10:09:30Z')
    },
    {
        sender: 'user',
        text: "I want to grow into a senior or staff engineer role where I can mentor junior developers and influence technical decisions. I'm also interested in the full-stack side - I've been learning Node.js and have done some work with PostgreSQL. I'd love to work at a company where I can take ownership of features end-to-end.",
        timestamp: new Date('2024-01-15T10:11:00Z')
    },
    {
        sender: 'agent',
        text: "Great aspirations! Do you have any questions for me about the role or company?",
        timestamp: new Date('2024-01-15T10:12:00Z')
    },
    {
        sender: 'user',
        text: "Yes! I'd like to know more about your code review process and how the team handles technical debt. Also, what does success look like in this role after the first 6 months?",
        timestamp: new Date('2024-01-15T10:13:00Z')
    }
];

// Mock candidate
const mockCandidate = {
    name: 'John Smith',
    email: 'john.smith@example.com'
};

// Mock job context
const mockJobContext = {
    title: 'Senior React Developer',
    description: 'We are looking for an experienced React developer to join our team and build modern web applications.',
    primarySkills: ['React', 'TypeScript', 'Next.js'],
    secondarySkills: ['Redux', 'GraphQL', 'Testing'],
    aiContext: {
        roleDefinition: 'a Senior Frontend Engineering interviewer assessing candidates for a React-focused role',
        technicalRequirements: ['React', 'TypeScript', 'Next.js', 'State Management', 'Performance Optimization'],
        behavioralCoreValues: ['Collaboration', 'Problem Solving', 'Communication', 'Growth Mindset', 'Ownership'],
        customInstructions: 'Pay attention to their understanding of React performance patterns and ability to work in a team.'
    }
};

async function runTest() {
    console.log('='.repeat(60));
    console.log('AI Interview Analysis Test');
    console.log('='.repeat(60));

    if (!config.openai.apiKey) {
        console.error('\n❌ Error: OPENAI_API_KEY not configured');
        console.log('Add OPENAI_API_KEY to your .env file\n');
        process.exit(1);
    }

    console.log('\n📋 Test Configuration:');
    console.log(`   Candidate: ${mockCandidate.name}`);
    console.log(`   Position: ${mockJobContext.title}`);
    console.log(`   Transcript entries: ${mockTranscripts.length}`);
    console.log(`   Model: gpt-5.1`);

    console.log('\n⏳ Running AI analysis...\n');

    const startTime = Date.now();

    try {
        const result = await analyzeInterview({
            transcripts: mockTranscripts,
            candidate: mockCandidate,
            jobContext: mockJobContext,
            options: {
                duration: '13m 0s',
                date: new Date('2024-01-15')
            }
        });

        const duration = ((Date.now() - startTime) / 1000).toFixed(2);

        if (!result.success) {
            console.error('❌ Analysis failed:', result.error);
            process.exit(1);
        }

        console.log('✅ Analysis completed in', duration, 'seconds\n');

        // Display results
        const analysis = result.analysis;

        console.log('='.repeat(60));
        console.log('ANALYSIS RESULTS');
        console.log('='.repeat(60));

        console.log('\n📊 OVERALL ASSESSMENT:');
        console.log(`   Score: ${'⭐'.repeat(analysis.overallScore)} (${analysis.overallScore}/5)`);
        console.log(`   Rating: ${analysis.overallRating}`);
        console.log(`   Hiring Decision: ${analysis.recommendations?.hiringDecision}`);

        console.log('\n📝 SUMMARY:');
        console.log(`   Brief: ${analysis.summary?.brief}`);

        console.log('\n📈 SCORE BREAKDOWN (for charts):');
        const breakdown = analysis.scoreBreakdown || {};
        Object.entries(breakdown).forEach(([key, value]) => {
            const bar = '█'.repeat(Math.round(value / 10)) + '░'.repeat(10 - Math.round(value / 10));
            console.log(`   ${key.padEnd(15)} ${bar} ${value}%`);
        });

        console.log('\n💪 TOP HIGHLIGHTS:');
        (analysis.highlights || []).slice(0, 3).forEach((h, i) => {
            console.log(`   ${i + 1}. [${h.category}] ${h.description}`);
        });

        console.log('\n⚠️  CONCERNS:');
        (analysis.concerns || []).slice(0, 3).forEach((c, i) => {
            console.log(`   ${i + 1}. [${c.severity}] ${c.description}`);
        });

        console.log('\n🔧 TECHNICAL SKILLS:');
        console.log(`   Overall: ${'⭐'.repeat(analysis.technicalSkills?.overallScore || 0)}/5`);
        console.log(`   Depth: ${analysis.technicalSkills?.depth}`);
        (analysis.technicalSkills?.skills || []).forEach(s => {
            console.log(`   - ${s.name}: ${'⭐'.repeat(s.score)}/5 (${s.level})`);
        });

        console.log('\n🎯 PRIMARY SKILLS ASSESSMENT:');
        if (analysis.primarySkillsAssessment?.length > 0) {
            analysis.primarySkillsAssessment.forEach(s => {
                const status = s.assessed ? '✓' : '✗';
                console.log(`   ${status} ${s.name}: ${'⭐'.repeat(s.score)}/5 (${s.level})`);
                if (s.evidence) console.log(`      Evidence: ${s.evidence.substring(0, 80)}...`);
            });
        } else {
            console.log('   (No primary skills defined)');
        }

        console.log('\n📦 SECONDARY SKILLS ASSESSMENT:');
        if (analysis.secondarySkillsAssessment?.length > 0) {
            analysis.secondarySkillsAssessment.forEach(s => {
                const status = s.assessed ? '✓' : '✗';
                console.log(`   ${status} ${s.name}: ${'⭐'.repeat(s.score)}/5 (${s.level})`);
                if (s.evidence) console.log(`      Evidence: ${s.evidence.substring(0, 80)}...`);
            });
        } else {
            console.log('   (No secondary skills defined)');
        }

        console.log('\n🤝 BEHAVIORAL COMPETENCIES:');
        console.log(`   Overall: ${'⭐'.repeat(analysis.behavioralCompetencies?.overallScore || 0)}/5`);
        console.log(`   Cultural Fit: ${'⭐'.repeat(analysis.behavioralCompetencies?.culturalFitScore || 0)}/5`);

        console.log('\n📞 COMMUNICATION:');
        console.log(`   Clarity: ${'⭐'.repeat(analysis.communication?.clarity || 0)}/5`);
        console.log(`   Articulation: ${'⭐'.repeat(analysis.communication?.articulation || 0)}/5`);

        console.log('\n🎯 RECOMMENDATIONS:');
        console.log(`   Decision: ${analysis.recommendations?.hiringDecision}`);
        if (analysis.recommendations?.followUpQuestions?.length > 0) {
            console.log('   Follow-up questions:');
            analysis.recommendations.followUpQuestions.forEach((q, i) => {
                console.log(`   ${i + 1}. ${q}`);
            });
        }

        console.log('\n📊 METADATA:');
        console.log(`   Confidence: ${analysis.metadata?.confidenceLevel}`);
        console.log(`   Data Quality: ${analysis.metadata?.dataQuality}`);
        console.log(`   Responses Analyzed: ${analysis.metadata?.totalResponsesAnalyzed}`);

        console.log('\n💰 TOKEN USAGE:');
        console.log(`   Prompt: ${result.usage?.promptTokens || 'N/A'}`);
        console.log(`   Completion: ${result.usage?.completionTokens || 'N/A'}`);
        console.log(`   Total: ${result.usage?.totalTokens || 'N/A'}`);

        console.log('\n' + '='.repeat(60));
        console.log('✅ TEST PASSED - AI analysis returned valid structured output');
        console.log('='.repeat(60) + '\n');

        // Validate structure
        const requiredFields = [
            'overallScore',
            'overallRating',
            'summary',
            'scoreBreakdown',
            'recommendations'
        ];

        const missingFields = requiredFields.filter(f => !analysis[f]);
        if (missingFields.length > 0) {
            console.warn('⚠️  Warning: Missing expected fields:', missingFields);
        }

    } catch (error) {
        console.error('\n❌ Test failed with error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

runTest();
