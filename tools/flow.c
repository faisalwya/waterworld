// The same shallow-water step the page runs on the graphics card (src/water.js), used here to let the river find its
// settled course before anyone arrives. gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC flow.c -o flow.so
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define AT(A,i,j) A[(size_t)(j)*n+(i)]
static inline int cl(int a,int n){return a<0?0:a>=n?n-1:a;}
static float lerp2(const float*A,int n,float x,float y){int i=(int)floorf(x),j=(int)floorf(y);float a=x-i,b=y-j;int i0=cl(i,n),i1=cl(i+1,n),j0=cl(j,n),j1=cl(j+1,n);
 return (AT(A,i0,j0)*(1-a)+AT(A,i1,j0)*a)*(1-b)+(AT(A,i0,j1)*(1-a)+AT(A,i1,j1)*a)*b;}
void run(int n,float dx,float dt,int steps,const float*b,const float*src,float*h,float*u,float*w){
 size_t N=(size_t)n*n;float*U=calloc(N,4),*W=calloc(N,4),*H=calloc(N,4);const float g=9.81f,V=.24f*dx/dt,E=1e-3f,man=.042f*.042f;
 for(int s=0;s<steps;s++){
  #pragma omp parallel for schedule(dynamic,16)
  for(int j=0;j<n;j++)for(int i=0;i<n;i++){float hc=AT(h,i,j),ec=hc+AT(b,i,j),uu=0,ww=0;
   if(i<n-1){float hr=AT(h,i+1,j),er=hr+AT(b,i+1,j);if((hc>E||hr>E)&&!(hc<=E&&ec>=er)&&!(hr<=E&&er>=ec)){
     float a=AT(u,i,j),c=.25f*(AT(w,i,j)+AT(w,i+1,j)+AT(w,i,cl(j-1,n))+AT(w,i+1,cl(j-1,n)));uu=lerp2(u,n,i-a*dt/dx,j-c*dt/dx)-g*dt/dx*(er-ec);
     float d=fmaxf(uu>0?hc:hr,.02f),q=sqrtf(uu*uu+c*c);uu/=1+dt*g*man*q/powf(d,1.3333f);float v=fabsf(AT(b,i+1,j)-AT(b,i,j))>.9f?2.4f:V;uu=fminf(v,fmaxf(-v,uu));}}
   if(j<n-1){float hr=AT(h,i,j+1),er=hr+AT(b,i,j+1);if((hc>E||hr>E)&&!(hc<=E&&ec>=er)&&!(hr<=E&&er>=ec)){
     float a=AT(w,i,j),c=.25f*(AT(u,i,j)+AT(u,i,j+1)+AT(u,cl(i-1,n),j)+AT(u,cl(i-1,n),j+1));ww=lerp2(w,n,i-c*dt/dx,j-a*dt/dx)-g*dt/dx*(er-ec);
     float d=fmaxf(ww>0?hc:hr,.02f),q=sqrtf(ww*ww+c*c);ww/=1+dt*g*man*q/powf(d,1.3333f);float v=fabsf(AT(b,i,j+1)-AT(b,i,j))>.9f?2.4f:V;ww=fminf(v,fmaxf(-v,ww));}}
   AT(U,i,j)=uu;AT(W,i,j)=ww;}
  #pragma omp parallel for schedule(static)
  for(int j=0;j<n;j++)for(int i=0;i<n;i++){float hc=AT(h,i,j),ur=AT(U,i,j),ul=i?AT(U,i-1,j):0,wd=AT(W,i,j),wu=j?AT(W,i,j-1):0;
   float hr=AT(h,cl(i+1,n),j),hl=AT(h,cl(i-1,n),j),hd=AT(h,i,cl(j+1,n)),hu=AT(h,i,cl(j-1,n));
   float f=ur*(ur>0?hc:hr)-ul*(ul>0?hl:hc)+wd*(wd>0?hc:hd)-wu*(wu>0?hu:hc);float q=hc-dt/dx*f+dt*AT(src,i,j);if(q<.012f)q-=dt*2e-4f;if(q<0)q=0;
   float B=AT(b,i,j);if(B<-1){int e=n-1-j<n-1-i?n-1-j:n-1-i;if(i<e)e=i;if(e<40){float k=(1-e/40.f);k*=k*.2f;q+=(fmaxf(0,-B)-q)*k;}}AT(H,i,j)=q;}
  memcpy(h,H,N*4);memcpy(u,U,N*4);memcpy(w,W,N*4);}
 free(U);free(W);free(H);}
