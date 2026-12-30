// Semi-global aggregation along four scan directions on a depth cost volume.
#include <cmath>
#include <algorithm>
#include <vector>
using namespace std;
extern "C" void sgm(int w,int h,int d,const float *c,const float *y,float *out) {
  const float p1=.027f;
  for(int path=0;path<4;path++){
    int step=path<2 ? 1 : w, n=path<2 ? w : h, rows=path<2 ? h : w;
    bool reverse=(path&1)!=0;
    vector<float> last(d+2), cur(d+2);
    for(int r=0;r<rows;r++){
      int start=(path<2 ? r*w : r)+(reverse?(n-1)*step:0);
      fill(last.begin(), last.end(), 0);
      float smallest=0;
      for(int a=0;a<n;a++){
        int i=start+(reverse?-a:a)*step;
        float delta=a?abs(y[i]-y[i+(reverse?step:-step)]):0;
        float limit=smallest + .05f+.31f/(1.f+delta*.24f);
        float low=1e6f;
        last[0]=last[d+1]=1e5f;
        for(int j=1;j<=d;j++){
          float add=min(limit,min(last[j],min(last[j+1],last[j-1])+p1))-smallest;
          float val=c[i*d+j-1]+add;
          cur[j]=val;
          out[i*d+j-1]+=val*.25f;
          low=min(low,val);
        }
        swap(last,cur);
        smallest=low;
      }
    }
  }
}
