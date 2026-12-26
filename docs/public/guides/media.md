---
title: Manage media
description: Upload, select, move, rename and delete images and files.
---

Media libraries appear in the sidebar. Each library maps to a folder in the repository, or to cloud storage on hosted Pro projects.

## Browse and upload

Open a library to browse its folders. Use **Upload** or drag files from your computer into the media pane. The upload overlay shows which folder will receive them. Use **New folder** to organize them. A library can limit which file types it accepts; if an upload is refused, ask whoever manages the project which types are allowed.

Files upload in order. When a name is taken, choose **Keep Both** to save a numbered copy, **Skip** to continue with the next file, or **Stop** to end the batch. Files already uploaded stay in the folder. If an upload fails, the remaining files continue and a summary lists the failures. If you can replace files, **Replace** updates the file at its existing path. When more conflicts are known, **Apply to All** repeats your choice for the remaining conflicts in this batch.

## Use media in content

In an image or file field, choose **Select** to pick an existing file from the library, or upload a new one directly from the field. In a rich-text field, type `/` to insert an image, or paste or drop several images together. Each paste or drop uses the same batch choices as the media library.

In the library or a multi-file picker, click a file and **Shift-click** another to select the range on the current page. Shift-click a selected file to deselect the range. Files outside the range keep their selection.

For fields that accept multiple files, click files in the order you want them or use the checkbox to the left of search to add the files on the current page in display order. You can search or open other folders without losing your picks. When selecting existing files, the picker fills only the remaining slots. If you upload more files than will fit, the entire upload is rejected before it starts. Click a selected file to deselect it, or use **Clear selection** to start over. Choose **Select** to apply your choices.

The field stores the file's public path, such as `/uploads/photo.jpg`. Pages CMS keeps temporary preview URLs out of your content.

## Image previews

When [self-hosted image resizing](/docs/self-hosting/environment-variables/#image-previews) or [Hosted Pro previews](/docs/billing/#image-previews) are enabled, collection lists, the media library and image fields can show smaller, cropped images. Images in the rich-text editor keep their original proportions. Your original files stay unchanged.

If a resized preview fails, select **Load original image** on that image. Only the selected file loads at full size. This can take a moment for large photos.

## Move, rename and delete

To move a file within its library, open the file’s menu, choose **Move to…**, expand the folder tree, select the destination and choose **Move**. In list or grid view, you can also drag a file onto a folder or onto an ancestor in the breadcrumb, including the library root.

To move or delete several files in the library, use the checkboxes beside the filenames in grid view or in the first column of the list. In either view, use the checkbox to the left of search to select or deselect files on this page. The count shows your total selection across pages. You can add files from other pages in the same folder. Changing the search or folder clears the library selection. Open the menu beside the selected count and choose **Move to…** or **Delete**, then confirm. Dragging a selected file moves the whole selection. Wait for the move to finish before opening another folder.

Pages CMS processes one file at a time. On GitHub, each move or deletion creates a separate commit and may trigger a site build. **Cancel** lets the current write finish and skips the rest. If a write fails, completed changes stay in place and unfinished files remain selected for retry.

Use **Rename** to change the filename or **Delete** to remove the file. If you rename, move or delete a file in an image or file picker, the current field reflects that change even if you close the picker without choosing **Select**. Save the entry to keep the updated field. Check your other content for links to the old path and update them when you move, rename or delete a file.
