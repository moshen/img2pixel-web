/*
slk_web.c - WebAssembly entry point for SLK_img2pixel

Runs the same processing pipeline as main/main_cmd.c (slk_process_image),
but on an RGBA pixel buffer handed over by JavaScript instead of files.
Image decoding/encoding is left to the browser.

Released into the public domain (CC0), like the rest of SoftLK-tools.
*/

#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

#define HLH_IMPLEMENTATION
#include "HLH.h"

#include "img2pixel.h"
#include "shared/image.h"

#define EXPORT(name) __attribute__((export_name(name)))

//Float parameters (index into fparams)
enum
{
   F_BLUR, F_X_OFF, F_Y_OFF, F_SHARP, F_BRIGHTNESS, F_CONTRAST,
   F_SATURATION, F_HUE, F_GAMMA, F_DITHER_AMOUNT, F_COUNT
};

//Integer parameters (index into iparams)
enum
{
   I_SAMPLE_MODE, I_SCALE_RELATIVE, I_SIZE_REL_X, I_SIZE_REL_Y, I_SIZE_ABS_X, I_SIZE_ABS_Y,
   I_KMEANSPP, I_TINT_R, I_TINT_G, I_TINT_B, I_ALPHA_THRESHOLD, I_TARGET_COLORS,
   I_DITHER_MODE, I_COLOR_DIST, I_PALETTE_COLORS, I_GEN_PALETTE, I_SEED, I_COUNT
};

static float fparams[F_COUNT];
static int32_t iparams[I_COUNT];
static uint32_t palette[256];

EXPORT("slk_fparams") float *slk_fparams(void) { return fparams; }
EXPORT("slk_iparams") int32_t *slk_iparams(void) { return iparams; }
EXPORT("slk_palette") uint32_t *slk_palette(void) { return palette; }
EXPORT("slk_malloc") void *slk_malloc(size_t n) { return malloc(n); }
EXPORT("slk_free") void slk_free(void *p) { free(p); }

//rgba: width*height pixels, 4 bytes each (RGBA byte order, as in ImageData).
//Returns an Image32 (int32 width, int32 height, then RGBA pixels), free with slk_free.
//If generate palette is set, the generated palette is written back into palette[].
EXPORT("slk_process") Image32 *slk_process(const uint32_t *rgba, int32_t in_w, int32_t in_h)
{
   if(rgba==NULL||in_w<=0||in_h<=0)
      return NULL;

   Image32 *img = image32_new(in_w,in_h);
   if(img==NULL)
      return NULL;
   memcpy(img->data,rgba,sizeof(*img->data)*(size_t)in_w*(size_t)in_h);

   int width,height;
   if(iparams[I_SCALE_RELATIVE])
   {
      width = img->width/HLH_non_zero(iparams[I_SIZE_REL_X]);
      height = img->height/HLH_non_zero(iparams[I_SIZE_REL_Y]);
   }
   else
   {
      width = iparams[I_SIZE_ABS_X];
      height = iparams[I_SIZE_ABS_Y];
   }
   if(width<1) width = 1;
   if(height<1) height = 1;

   SLK_dither_config cfg = {0};
   cfg.color_dist = (SLK_color_distance)iparams[I_COLOR_DIST];
   cfg.dither_mode = (SLK_dither)iparams[I_DITHER_MODE];
   cfg.alpha_threshold = iparams[I_ALPHA_THRESHOLD];
   cfg.palette_colors = HLH_max(1,HLH_min(256,iparams[I_PALETTE_COLORS]));
   cfg.dither_amount = fparams[F_DITHER_AMOUNT];
   cfg.target_colors = iparams[I_TARGET_COLORS];
   memcpy(cfg.palette,palette,sizeof(palette));

   //Same order as slk_process_image in main_cmd.c
   Image64 *img64 = image32to64(img);
   free(img);
   image64_blur(img64,fparams[F_BLUR]);
   Image64 *sampled = image64_sample(img64,width,height,iparams[I_SAMPLE_MODE],fparams[F_X_OFF],fparams[F_Y_OFF]);
   free(img64);
   image64_sharpen(sampled,fparams[F_SHARP]);
   image64_hscb(sampled,fparams[F_HUE],fparams[F_SATURATION],fparams[F_CONTRAST],fparams[F_BRIGHTNESS]);
   image64_gamma(sampled,fparams[F_GAMMA]);
   image64_tint(sampled,(uint8_t)iparams[I_TINT_R],(uint8_t)iparams[I_TINT_G],(uint8_t)iparams[I_TINT_B]);

   if(iparams[I_GEN_PALETTE])
   {
      Image32 *img_kmeans = image64to32(sampled);
      image32_kmeans(img_kmeans,cfg.palette,cfg.palette_colors,(uint64_t)(uint32_t)iparams[I_SEED],iparams[I_KMEANSPP]);
      free(img_kmeans);
      memcpy(palette,cfg.palette,sizeof(palette));
   }

   SLK_img8and32 out = image64_dither(sampled,&cfg);
   free(sampled);
   free(out.img8);

   return out.img32;
}
