/**
 * Fix corrupted messages in the database
 *
 * Fixes:
 * - tool-result parts missing 'result' field
 * - tool-invocations missing matching tool-results (adds placeholder)
 * - providerExecuted: null fields
 *
 * Usage: node scripts/fix-messages.js [chatId]
 * If chatId is provided, only fixes that chat. Otherwise fixes all messages.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import config from '../src/config.js';

const chatId = process.argv[2];

async function main() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(config.db.uri, config.db.options);
  console.log('Connected!\n');

  const Message = mongoose.model('Message', new mongoose.Schema({}, { strict: false }), 'HISTORY_MESSAGES');

  const query = chatId ? { chatId } : {};
  const messages = await Message.find(query).sort({ chatId: 1, createdAt: 1 });

  console.log(`Found ${messages.length} messages${chatId ? ` for chat: ${chatId}` : ''}\n`);

  let fixedCount = 0;
  let totalFixes = 0;

  // Group messages by chatId
  const messagesByChat = new Map();
  for (const msg of messages) {
    const cid = msg.chatId;
    if (!messagesByChat.has(cid)) {
      messagesByChat.set(cid, []);
    }
    messagesByChat.get(cid).push(msg);
  }

  for (const [cid, chatMessages] of messagesByChat) {
    console.log(`\nProcessing chat: ${cid} (${chatMessages.length} messages)`);

    // First pass: collect tool calls and results
    const toolCalls = new Map(); // toolCallId -> { messageId, toolName }
    const toolResults = new Set(); // toolCallIds that have valid results

    for (const msg of chatMessages) {
      if (!msg.parts) continue;

      for (const part of msg.parts) {
        if (part.type === 'tool-invocation' && part.toolCallId) {
          toolCalls.set(part.toolCallId, {
            messageId: msg._id,
            messageUuid: msg.id,
            toolName: part.toolName
          });
        }
        if (part.type === 'tool-result' && part.toolCallId && part.result !== undefined) {
          toolResults.add(part.toolCallId);
        }
      }
    }

    // Find orphaned calls (no valid result)
    const orphanedCalls = [];
    toolCalls.forEach((info, callId) => {
      if (!toolResults.has(callId)) {
        orphanedCalls.push({ callId, ...info });
      }
    });

    if (orphanedCalls.length > 0) {
      console.log(`  Found ${orphanedCalls.length} orphaned tool calls`);
    }

    // Second pass: fix messages
    for (const msg of chatMessages) {
      if (!msg.parts || msg.parts.length === 0) continue;

      let modified = false;
      const fixes = [];

      // Fix each part
      for (let i = 0; i < msg.parts.length; i++) {
        const part = msg.parts[i];

        // Fix 1: Remove providerExecuted: null
        if ('providerExecuted' in part && part.providerExecuted === null) {
          delete msg.parts[i].providerExecuted;
          fixes.push('removed providerExecuted:null');
          modified = true;
        }

        // Fix 2: Ensure tool-invocation has input
        if (part.type === 'tool-invocation' && part.input === undefined) {
          msg.parts[i].input = part.rawInput !== undefined ? part.rawInput : {};
          fixes.push(`added input to tool-invocation ${part.toolCallId}`);
          modified = true;
        }

        // Fix 3: Ensure tool-result has result field
        if (part.type === 'tool-result' && part.result === undefined) {
          msg.parts[i].result = { completed: true, fixed: true };
          fixes.push(`added result to tool-result ${part.toolCallId}`);
          modified = true;
        }
      }

      // Fix 4: Add missing tool-results for orphaned calls in this message
      if (msg.role === 'assistant') {
        for (const orphan of orphanedCalls) {
          if (orphan.messageId.equals(msg._id)) {
            // Check if we already have a tool-result for this call
            const hasResult = msg.parts.some(
              p => p.type === 'tool-result' && p.toolCallId === orphan.callId
            );

            if (!hasResult) {
              msg.parts.push({
                type: 'tool-result',
                toolCallId: orphan.callId,
                toolName: orphan.toolName || 'unknown',
                result: { cancelled: true, message: 'Operation was cancelled', fixed: true }
              });
              fixes.push(`added placeholder result for ${orphan.callId}`);
              modified = true;
            }
          }
        }
      }

      if (modified) {
        msg.markModified('parts');
        await msg.save();
        fixedCount++;
        totalFixes += fixes.length;
        console.log(`  Fixed message ${msg.id}: ${fixes.join(', ')}`);
      }
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log(`Done. Fixed ${fixedCount} messages with ${totalFixes} total fixes.`);

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
