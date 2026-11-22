"""Editable sculptural front/back control curves for the Le Male study.

These are artist reconstruction coordinates, not product measurements. They
separate anatomical planes from the silhouette and avoid normalizing a whole
row's depth to one local bump. References and unsupported regions are recorded
in the companion research report.
"""
from math import cos, sin, sqrt
from functools import lru_cache

# Rows: normalized body height, front depths in artist millimetres at the
# normalized lateral positions below. Bilateral symmetry is only an initial
# reconstruction assumption. Pectorals and lower pelvis have independent rows.
X_KNOTS = [0, .10, .24, .42, .60, .76, .88, .96, 1]
FRONT_ROWS = [
    (0,    [14.3,14.3,14.3,14.2,13.9,13.3,11.9,8.0,0]),
    (.035,[15.8,15.7,15.4,15.0,14.5,13.8,12.0,8.0,0]),
    (.08, [18.5,18.1,17.4,16.2,14.5,13.8,12.2,8.0,0]),
    (.14, [21.0,20.8,19.5,17.0,14.8,14.1,12.3,8.0,0]),
    (.21, [21.7,21.4,20.2,17.1,15.0,14.5,12.8,8.5,0]),
    (.29, [18.8,18.6,17.8,16.4,14.5,14.3,12.7,8.5,0]),
    (.36, [16.2,16.1,15.9,15.6,14.7,14.3,12.7,8.5,0]),
    (.43, [15.9,16.1,16.4,16.1,15.0,14.3,12.5,8.4,0]),
    (.51, [16.6,17.1,17.6,17.1,15.7,14.8,12.7,8.5,0]),
    (.59, [17.5,18.0,18.5,18.0,16.1,15.1,12.9,8.6,0]),
    (.66, [18.3,18.7,19.1,18.5,16.7,15.7,13.1,8.7,0]),
    (.704,[18.5,18.7,18.8,18.5,17.7,16.6,13.8,9.0,0]),
    (.731,[19.5,19.3,19.0,19.2,19.3,18.2,14.5,9.3,0]),
    (.757,[20.0,20.1,20.6,21.4,21.5,20.0,15.7,10.0,0]),
    (.80, [20.2,20.9,22.1,23.1,23.0,21.6,17.0,10.8,0]),
    (.845,[20.2,20.9,21.7,22.1,21.8,20.4,16.4,10.7,0]),
    (.883,[18.4,18.6,19.0,19.3,19.1,18.2,15.2,10.4,0]),
    (.915,[15.1,15.0,15.0,15.2,15.0,14.3,12.7,9.1,0]),
    (.947,[12.5,12.5,12.4,12.2,11.9,11.2,9.8,7.5,0]),
    (.978,[10.9,10.9,10.7,10.4,10.0,9.1,7.8,5.8,0]),
    (1,   [10.5,10.45,10.2,9.5,8.4,6.8,5.0,2.9,0]),
]
BACK_ROWS = [
    (0,    [13.5,13.5,13.8,14.0,13.5,12.2,10.6,7.0,0]),
    (.06, [15.6,15.9,17.1,18.0,17.6,15.5,12.5,8.0,0]),
    (.15, [17.7,18.5,19.6,20.5,20.0,17.8,14.0,8.7,0]),
    (.24, [16.7,17.1,18.0,18.9,18.3,16.4,13.3,8.5,0]),
    (.35, [12.4,12.8,13.6,14.7,15.1,14.7,12.4,8.1,0]),
    (.45, [9.3,9.8,11.0,12.4,13.5,13.7,11.9,7.8,0]),
    (.56, [10.7,11.3,12.8,14.5,15.7,15.3,12.8,8.5,0]),
    (.68, [13.8,14.3,15.8,17.3,17.6,16.6,13.6,9.0,0]),
    (.79, [15.4,16.0,17.1,18.0,18.4,17.1,14.0,9.2,0]),
    (.86, [15.6,15.9,16.2,16.8,17.0,16.1,13.7,9.1,0]),
    (.92, [13.6,13.5,13.4,13.3,13.0,12.7,11.2,8.0,0]),
    (.97, [11.1,11.0,10.9,10.5,10.1,9.3,7.9,5.9,0]),
    (1,   [10.5,10.45,10.2,9.5,8.4,6.8,5.0,2.9,0]),
]


@lru_cache(maxsize=4096)
def second_derivatives(points):
    """Natural C2 control-curve spline; continuous reflection gradients."""
    count=len(points);lower=[0.0]*count;diag=[1.0]*count;upper=[0.0]*count;rhs=[0.0]*count
    for i in range(1,count-1):
        h0=points[i][0]-points[i-1][0];h1=points[i+1][0]-points[i][0]
        lower[i]=h0;diag[i]=2*(h0+h1);upper[i]=h1
        rhs[i]=6*((points[i+1][1]-points[i][1])/h1-(points[i][1]-points[i-1][1])/h0)
    for i in range(1,count):
        ratio=lower[i]/diag[i-1];diag[i]-=ratio*upper[i-1];rhs[i]-=ratio*rhs[i-1]
    values=[0.0]*count;values[-1]=rhs[-1]/diag[-1]
    for i in range(count-2,-1,-1):values[i]=(rhs[i]-upper[i]*values[i+1])/diag[i]
    return values


def interpolate(points, value):
    """C2 sparse anatomy controls, linear dense observed silhouette samples."""
    if value <= points[0][0]:
        return points[0][1]
    if value >= points[-1][0]:
        return points[-1][1]
    i = next(i for i in range(len(points)-1) if points[i+1][0] >= value)
    x0,y0=points[i];x1,y1=points[i+1];h=x1-x0;t=(value-x0)/h
    if len(points)>50:return y0+(y1-y0)*t
    second=second_derivatives(tuple((float(x),float(y)) for x,y in points))
    a,b=1-t,t
    return a*y0+b*y1+((a**3-a)*second[i]+(b**3-b)*second[i+1])*h*h/6


def make_control_surface(profile, overall_height, body_height, width_factor=1):
    def point(z, theta, inset=0):
        u=max(0,min(1,z/body_height));blend=max(0,min(1,(u-.90)/.08));blend=blend*blend*(3-2*blend)
        width=max(.002,interpolate(profile,z))*(1+(width_factor-1)*(1-blend))
        # Angle distribution supplies denser front/side samples without forcing
        # the actual depth to an elliptical or width-scaled cross-section.
        xn=sin(theta);x=width*xn;rows=FRONT_ROWS if cos(theta)>=0 else BACK_ROWS
        # Interpolate departures from a circular edge rather than joining the
        # side with a finite-slope y(x) cusp. This keeps closed side normals
        # smooth while retaining the locally sculpted anterior/posterior planes.
        depths=[]
        for urow,values in rows:
            factors=[values[i]/sqrt(1-xx*xx) for i,xx in enumerate(X_KNOTS[:-1])]
            factors.append(factors[-1])
            depths.append((urow,interpolate(list(zip(X_KNOTS,factors)),abs(xn))*abs(cos(theta))))
        depth=interpolate(depths,u)*.001*(overall_height/.15)
        y=-depth if cos(theta)>=0 else depth
        oval=((u-.815)/.087)**2+((y+.0005)/.0087)**2
        if oval<1:
            blend=min(1,max(0,(1-oval)/.40));blend=blend*blend*(3-2*blend)
            x=(abs(x)+(width-abs(x))*blend)*(1 if xn>=0 else -1)
        if inset:
            # A closed interior approximation inside the observed outer form.
            # Radial shrink preserves the sculptural cavity without filling
            # pectoral/pelvic relief with a second, unrelated generic torso.
            x*=max(.1,(width-inset)/width)
            extent=max(.003,interpolate([(v[0],max(v[1])) for v in rows],u)*.001*(overall_height/.15))
            y*=max(.1,(extent-inset)/extent)
        return x,y,z
    return point
