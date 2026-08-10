// ============================================================================
//  Fix Program Status IDs
//  Updates all programs to have proper statusId values based on progressPercent:
//    progressPercent === 0   → statusId: 1 (NOT_STARTED_PROG)
//    progressPercent === 100 → statusId: 3 (COMPLETED_PROG)
//    progressPercent > 0 AND < 100 → statusId: 2 (IN_PROGRESS_PROG)
// ============================================================================

import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function fixProgramStatuses() {
  console.log('🔍 Scanning programs for missing or incorrect statusId values...\n')

  // Fetch the correct status IDs from the dictionary
  const notStartedStatus = await db.statusDictionary.findUnique({ where: { statusCode: 'NOT_STARTED_PROG' } })
  const inProgressStatus = await db.statusDictionary.findUnique({ where: { statusCode: 'IN_PROGRESS_PROG' } })
  const completedStatus = await db.statusDictionary.findUnique({ where: { statusCode: 'COMPLETED_PROG' } })

  if (!notStartedStatus || !inProgressStatus || !completedStatus) {
    console.error('❌ Required status codes not found in StatusDictionary!')
    console.error('   NOT_STARTED_PROG:', notStartedStatus)
    console.error('   IN_PROGRESS_PROG:', inProgressStatus)
    console.error('   COMPLETED_PROG:', completedStatus)
    await db.$disconnect()
    process.exit(1)
  }

  console.log('✅ Status codes found:')
  console.log(`   NOT_STARTED_PROG → id: ${notStartedStatus.statusId}`)
  console.log(`   IN_PROGRESS_PROG → id: ${inProgressStatus.statusId}`)
  console.log(`   COMPLETED_PROG   → id: ${completedStatus.statusId}\n`)

  // Get all programs
  const programs = await db.program.findMany({
    select: { programId: true, programName: true, progressPercent: true, statusId: true },
  })

  console.log(`📊 Total programs: ${programs.length}\n`)

  let updated = 0
  let skipped = 0

  for (const program of programs) {
    let correctStatusId: number

    if (program.progressPercent === 0) {
      correctStatusId = notStartedStatus.statusId
    } else if (program.progressPercent === 100) {
      correctStatusId = completedStatus.statusId
    } else {
      correctStatusId = inProgressStatus.statusId
    }

    if (program.statusId === correctStatusId) {
      skipped++
      continue
    }

    // Update the program
    await db.program.update({
      where: { programId: program.programId },
      data: { statusId: correctStatusId },
    })

    const prevStatus = program.statusId ?? 'NULL'
    console.log(`  ✏️  Program #${program.programId} "${program.programName.substring(0, 45)}" — progressPercent: ${program.progressPercent}%, statusId: ${prevStatus} → ${correctStatusId}`)
    updated++
  }

  console.log(`\n📈 Summary:`)
  console.log(`   Updated: ${updated}`)
  console.log(`   Skipped (already correct): ${skipped}`)
  console.log(`   Total: ${programs.length}`)

  await db.$disconnect()
}

fixProgramStatuses().catch((err) => {
  console.error('❌ Script failed:', err)
  process.exit(1)
})
