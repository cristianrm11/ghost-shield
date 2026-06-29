import * as p from '@clack/prompts';
import pc from 'picocolors';
import { createProfile, listProfiles, deleteProfile } from '../../stealth/profile.js';

export async function profile(): Promise<void> {
  p.intro(pc.cyan('Ghost Shield — Profile Manager'));

  const action = await p.select({
    message: 'What would you like to do?',
    options: [
      { value: 'list', label: 'List profiles' },
      { value: 'create', label: 'Create new profile' },
      { value: 'delete', label: 'Delete a profile' },
    ],
  });
  if (p.isCancel(action)) { p.cancel('Cancelled'); process.exit(0); }

  if (action === 'list') {
    const profiles = listProfiles();
    if (profiles.length === 0) {
      p.outro(pc.yellow('No profiles found. Run: ghost-shield harden to create one.'));
      return;
    }

    console.log('\n' + pc.bold('Browser Profiles'));
    console.log(pc.dim('─'.repeat(60)));
    for (const pr of profiles) {
      console.log(`  ${pc.bold(pr.name)} ${pc.dim(`(${pr.id})`)}`);
      console.log(`    UA:        ${pc.dim(pr.userAgent.slice(0, 60))}...`);
      console.log(`    Viewport:  ${pr.viewport.width}×${pr.viewport.height}`);
      console.log(`    Timezone:  ${pr.timezone}`);
      console.log(`    Last used: ${new Date(pr.lastUsedAt).toLocaleString()}`);
      console.log();
    }
    p.outro(pc.green(`${profiles.length} profile(s)`));
  }

  if (action === 'create') {
    const name = await p.text({ message: 'Profile name', placeholder: 'work-account' });
    if (p.isCancel(name)) { p.cancel('Cancelled'); process.exit(0); }
    const pr = createProfile((name as string) || 'default');
    p.outro(pc.green(`Created profile "${pr.name}" (${pr.id})`));
  }

  if (action === 'delete') {
    const profiles = listProfiles();
    if (profiles.length === 0) {
      p.outro(pc.yellow('No profiles to delete.'));
      return;
    }

    const choice = await p.select({
      message: 'Select profile to delete',
      options: profiles.map((pr) => ({ value: pr.id, label: pr.name, hint: pr.id })),
    });
    if (p.isCancel(choice)) { p.cancel('Cancelled'); process.exit(0); }

    const confirm = await p.confirm({ message: 'Are you sure? This cannot be undone.', initialValue: false });
    if (p.isCancel(confirm) || !confirm) { p.cancel('Cancelled'); process.exit(0); }

    deleteProfile(choice as string);
    p.outro(pc.green('Profile deleted.'));
  }
}
