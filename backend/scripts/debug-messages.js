/**
 * Debug script to inspect chat messages
 *
 * Usage: node scripts/debug-messages.js <chatId>
 * Example: node scripts/debug-messages.js e5bb6f42-8ecd-40bd-9f96-44bac5dece47
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import config from '../src/config.js';

const chatId = process.argv[2];

if (!chatId) {
  console.error('Usage: node scripts/debug-messages.js <chatId>');
  process.exit(1);
}

async function main() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(config.db.uri, config.db.options);
  console.log('Connected!\n');

  const Message = mongoose.model('Message', new mongoose.Schema({}, { strict: false }), 'HISTORY_MESSAGES');

  const messages = await Message.find({ chatId }).sort({ createdAt: 1 }).lean();

  console.log(`Found ${messages.length} messages for chat: ${chatId}\n`);
  console.log('='.repeat(80));

  // Collect all tool calls and results
  const toolCalls = new Map(); // toolCallId -> { message index, toolName, hasResult }
  const toolResults = new Set(); // toolCallIds that have results

  // First pass: collect all tool calls and results
  messages.forEach((msg, idx) => {
    if (!msg.parts) return;

    for (const part of msg.parts) {
      if (part.type === 'tool-invocation' && part.toolCallId) {
        toolCalls.set(part.toolCallId, {
          messageIndex: idx,
          toolName: part.toolName,
          role: msg.role,
          hasResult: false
        });
      }
      if (part.type === 'tool-result' && part.toolCallId) {
        toolResults.add(part.toolCallId);
        if (toolCalls.has(part.toolCallId)) {
          toolCalls.get(part.toolCallId).hasResult = true;
        }
      }
    }
  });

  // Find orphaned tool calls
  const orphanedCalls = [];
  toolCalls.forEach((info, toolCallId) => {
    if (!toolResults.has(toolCallId)) {
      orphanedCalls.push({ toolCallId, ...info });
    }
  });

  // Print summary
  console.log('\n📊 SUMMARY');
  console.log('='.repeat(80));
  console.log(`Total messages: ${messages.length}`);
  console.log(`Total tool calls: ${toolCalls.size}`);
  console.log(`Total tool results: ${toolResults.size}`);
  console.log(`Orphaned tool calls (missing results): ${orphanedCalls.length}`);

  if (orphanedCalls.length > 0) {
    console.log('\n⚠️  ORPHANED TOOL CALLS (missing results):');
    console.log('-'.repeat(80));
    for (const orphan of orphanedCalls) {
      console.log(`  - toolCallId: ${orphan.toolCallId}`);
      console.log(`    toolName: ${orphan.toolName}`);
      console.log(`    in message #${orphan.messageIndex} (role: ${orphan.role})`);
      console.log('');
    }
  }

  // Print each message with details
  console.log('\n📝 MESSAGE DETAILS');
  console.log('='.repeat(80));

  messages.forEach((msg, idx) => {
    console.log(`\n[${idx}] ${msg.role.toUpperCase()} - ${msg.createdAt}`);
    console.log(`    id: ${msg.id}`);

    if (!msg.parts || msg.parts.length === 0) {
      console.log('    parts: (empty)');
      return;
    }

    console.log(`    parts (${msg.parts.length}):`);

    for (const part of msg.parts) {
      const type = part.type;

      if (type === 'text') {
        const text = part.text || '';
        const preview = text.length > 100 ? text.substring(0, 100) + '...' : text;
        console.log(`      - text: "${preview}"`);
      }
      else if (type === 'tool-invocation') {
        const isOrphan = !toolResults.has(part.toolCallId);
        const status = isOrphan ? '❌ ORPHAN' : '✅';
        console.log(`      - tool-invocation: ${part.toolName} ${status}`);
        console.log(`        toolCallId: ${part.toolCallId}`);
        if (part.input) {
          const inputStr = JSON.stringify(part.input);
          const preview = inputStr.length > 80 ? inputStr.substring(0, 80) + '...' : inputStr;
          console.log(`        input: ${preview}`);
        }
        if (part.providerExecuted !== undefined) {
          console.log(`        providerExecuted: ${part.providerExecuted}`);
        }
      }
      else if (type === 'tool-result') {
        console.log(`      - tool-result: ${part.toolName} ✅`);
        console.log(`        toolCallId: ${part.toolCallId}`);
        if (part.result) {
          const resultStr = JSON.stringify(part.result);
          const preview = resultStr.length > 80 ? resultStr.substring(0, 80) + '...' : resultStr;
          console.log(`        result: ${preview}`);
        }
      }
      else {
        console.log(`      - ${type}: ${JSON.stringify(part).substring(0, 100)}`);
      }
    }
  });

  // Print the specific orphaned tool call ID from the error
  const errorToolCallId = 'toolu_01Hfbf5cMLGgaRw73RzrcNgT';
  console.log('\n🔍 SEARCHING FOR ERROR TOOL CALL ID');
  console.log('='.repeat(80));
  console.log(`Looking for: ${errorToolCallId}`);

  let found = false;
  messages.forEach((msg, idx) => {
    if (!msg.parts) return;
    for (const part of msg.parts) {
      if (part.toolCallId === errorToolCallId) {
        found = true;
        console.log(`\nFound in message #${idx} (${msg.role}):`);
        console.log(`  type: ${part.type}`);
        console.log(`  toolName: ${part.toolName}`);
        console.log(`  Full part:`, JSON.stringify(part, null, 2));
      }
    }
  });

  if (!found) {
    console.log('\n⚠️  Tool call ID not found in any message!');
    console.log('This suggests the problematic tool call is in the CURRENT request, not DB.');
  }

  await mongoose.disconnect();
  console.log('\n\nDone.');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
