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

The field stores the file's public path, such as `/uploads/photo.jpg`. Pages CMS keeps temporary preview URLs out of your content.

## Image previews

When [self-hosted image resizing](/docs/self-hosting/environment-variables/#image-previews) or [Hosted Pro previews](/docs/billing/#image-previews) are enabled, collection lists, the media library and image fields can show smaller, cropped images. Images in the rich-text editor keep their original proportions. Your original files stay unchanged.

If a resized preview fails, select **Load original image** on that image. Only the selected file loads at full size. This can take a moment for large photos.

## Move, rename and delete

To move a file within its library, open the file’s menu, choose **Move to…**, expand the folder tree, select the destination and choose **Move**. In list or grid view, you can also drag a file onto a folder or onto an ancestor in the breadcrumb, including the library root.

Use **Rename** to change the filename or **Delete** to remove the file. Check your content for links to the old path and update them when you move, rename or delete a file.
