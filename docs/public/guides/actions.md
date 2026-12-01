---
title: Run actions
description: Trigger GitHub workflows, such as a deploy, from Pages CMS.
---

Actions are buttons that start a GitHub Actions workflow, such as a deploy. They appear in the sidebar, on the Overview, or on collection, entry, file and media pages, depending on how they're [configured](/docs/configuration/actions/).

1. Choose the action's button.
2. Fill in any inputs and confirm.
3. Open **⋮** beside the action to see its three most recent runs in this context, including who started each run. Inside an action menu, open the chevron at the right of the action’s row. Repository managers can choose **View run history** to see the latest 100 runs of that action on the branch.

A started run hasn't necessarily succeeded: check its status. Use **Cancel run** to stop it, unless the action disables cancelling, or open a completed run’s **⋮** menu and choose **Run again** to repeat it with the same inputs.

Invited collaborators can run configured actions by default, including on self-hosted and hosted Free projects. On hosted Pro, use [roles](/docs/guides/roles/) to limit which actions a collaborator can run on each branch.
